// Pays Orbs from the server. There is no service account key here: the server signs in as
// one payout account. The only thing firestore.rules let it do beyond any new member is
// write the fixed entries in app/orb-payout/model.ts. A super admin switches it on in /admin/programs.
import { createHmac } from "node:crypto";
import { payoutAmounts, payoutEntryId, type PayoutReason, type PayoutResult, type PayoutState } from "../orb-payout/model";
import { inviteRules, referralEntryId, type ReferralResult } from "../invites/model";
import { decode, documentsUrl, type Value } from "./public-firestore";
import { readRecord, removeRecord, writeRecord } from "./user-firestore";

type Login = { email: string; password: string };
type Session = { idToken: string; uid: string };
const registration = ["private_integrations", "orb_payout"] as const;

/** The login comes from a server-only secret, so nobody has to choose, copy or store a password. */
export function payoutLogin(secret: string | undefined): Login | null {
  if (!secret) return null;
  const derive = (use: string) => createHmac("sha256", secret).update(`uau-orb-payout:${use}`).digest("hex");
  // A new secret gives a new address too: switching on again then simply registers a new account.
  return { email: `orb-payout-${derive("address").slice(0, 24)}@uau.unframe.kr`, password: `Uau-${derive("password")}` };
}

const configuredLogin = () => payoutLogin(process.env.IMWEB_CLIENT_SECRET);

async function identity(method: "signInWithPassword" | "signUp", login: Login): Promise<Session | null> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!key) throw new Error("Firebase is not configured.");
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(6000),
    body: JSON.stringify({ ...login, returnSecureToken: true }),
  });
  const body = await response.json().catch(() => ({})) as { idToken?: string; localId?: string; error?: { message?: string } };
  if (response.ok && body.idToken && body.localId) return { idToken: body.idToken, uid: body.localId };
  const code = String(body.error?.message || "").split(" ")[0];
  if (method === "signInWithPassword" && /^(EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS)$/.test(code)) return null;
  throw new Error(`Payout account ${method} failed: ${/^[A-Z_]{1,60}$/.test(code) ? code : response.status}.`);
}

/** Adds the fixed amount and its ledger entry in one commit. The rules refuse a second one. */
async function commitPayout(session: Session, reason: PayoutReason, uid: string) {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  const name = (path: string) => `${base.slice(base.indexOf("projects/"))}/${path}`;
  const entryId = payoutEntryId(reason, uid);
  const response = await fetch(`${base}:commit`, {
    method: "POST", headers: { authorization: `Bearer ${session.idToken}`, "content-type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(6000),
    body: JSON.stringify({ writes: [
      {
        update: { name: name(`credit_wallets/${uid}`), fields: { lastEntry: { stringValue: entryId } } },
        updateMask: { fieldPaths: ["lastEntry"] },
        updateTransforms: [{ fieldPath: "balance", increment: { integerValue: String(payoutAmounts[reason]) } }, { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      },
      {
        update: { name: name(`credit_ledger/${entryId}`), fields: { uid: { stringValue: uid }, delta: { integerValue: String(payoutAmounts[reason]) }, reason: { stringValue: reason }, by: { stringValue: session.uid } } },
        updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: false },
      },
    ] }),
  });
  if (!response.ok) throw new Error(`Orb payout failed with ${response.status}.`);
}

const hasEntry = async (artistToken: string, entryId: string) => {
  // Before the entry exists the rules hide it, which reads as a refusal.
  try { return Boolean(await readRecord(artistToken, "credit_ledger", entryId)); } catch { return false; }
};

/**
 * The caller must already have checked that this artist has earned the reason.
 * Never throws: an artist who can't be paid now is told so, and can press again.
 */
export async function payOrbs(artistToken: string, uid: string, reason: PayoutReason): Promise<PayoutResult> {
  const entryId = payoutEntryId(reason, uid);
  if (await hasEntry(artistToken, entryId)) return "already";
  try {
    const login = configuredLogin();
    const session = login && await identity("signInWithPassword", login);
    if (!session) return "waiting";
    await commitPayout(session, reason, uid);
    return "paid";
  } catch (error) {
    // The write may have gone through although its answer was lost, or a second press was faster.
    if (await hasEntry(artistToken, entryId)) return "paid";
    console.error("orb payout:", error instanceof Error ? error.message : "unknown");
    return "waiting";
  }
}

/** Every call uses the super admin's own token first; the rules refuse everyone else. */
export async function payoutState(adminToken: string): Promise<PayoutState> {
  const saved = await readRecord(adminToken, ...registration);
  const login = configuredLogin();
  if (!login) return "unavailable";
  if (!saved) return "off";
  const session = await identity("signInWithPassword", login);
  if (!session || session.uid !== saved.data.uid) return "old";
  // The new rules let the payout account read its own registration, so this shows whether they are live.
  try { return (await readRecord(session.idToken, ...registration)) ? "on" : "rules"; } catch { return "rules"; }
}

export async function startPayout(adminToken: string): Promise<PayoutState> {
  await readRecord(adminToken, ...registration);
  const login = configuredLogin();
  if (!login) return "unavailable";
  const session = await identity("signInWithPassword", login) ?? await identity("signUp", login);
  if (!session) return "unavailable";
  await writeRecord(adminToken, ...registration, { uid: session.uid, startedAt: new Date() });
  return payoutState(adminToken);
}

export async function stopPayout(adminToken: string): Promise<PayoutState> {
  await removeRecord(adminToken, ...registration);
  return payoutState(adminToken);
}

// ---- Invites: 5 Orbs to the inviter for each invited artist who is ready ----

/** The invited artist's public page shows at least 3 works. Anyone may read a published page. */
async function inviteeHasPage(inviteeUid: string) {
  const base = documentsUrl();
  if (!base) return false;
  const structuredQuery = {
    from: [{ collectionId: "public_profiles" }],
    where: { compositeFilter: { op: "AND", filters: [
      { fieldFilter: { field: { fieldPath: "ownerUid" }, op: "EQUAL", value: { stringValue: inviteeUid } } },
      { fieldFilter: { field: { fieldPath: "published" }, op: "EQUAL", value: { booleanValue: true } } },
    ] } },
    limit: 3,
  };
  const response = await fetch(`${base}:runQuery`, { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", body: JSON.stringify({ structuredQuery }), signal: AbortSignal.timeout(6000) });
  if (!response.ok) return false;
  const rows = await response.json() as { document?: { fields?: Record<string, Value> } }[];
  return rows.some(row => {
    const works = row.document?.fields?.siteWorks ? decode(row.document.fields.siteWorks) : [];
    return Array.isArray(works) && works.length >= inviteRules.requiredWorks;
  });
}

/** Four writes in one commit: the Orbs, the entry, the invite marked rewarded and the inviter's count. */
async function commitReferral(session: Session, referrerUid: string, inviteeUid: string) {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  const name = (path: string) => `${base.slice(base.indexOf("projects/"))}/${path}`;
  const entryId = referralEntryId(referrerUid, inviteeUid);
  const orbs = String(inviteRules.referralOrbs);
  const response = await fetch(`${base}:commit`, {
    method: "POST", headers: { authorization: `Bearer ${session.idToken}`, "content-type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(6000),
    body: JSON.stringify({ writes: [
      {
        update: { name: name(`credit_wallets/${referrerUid}`), fields: { lastEntry: { stringValue: entryId } } },
        updateMask: { fieldPaths: ["lastEntry"] },
        updateTransforms: [{ fieldPath: "balance", increment: { integerValue: orbs } }, { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      },
      {
        update: { name: name(`credit_ledger/${entryId}`), fields: { uid: { stringValue: referrerUid }, delta: { integerValue: orbs }, reason: { stringValue: "referral" }, ref: { stringValue: inviteeUid }, by: { stringValue: session.uid } } },
        updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: false },
      },
      {
        update: { name: name(`invites/${inviteeUid}`), fields: { rewarded: { booleanValue: true } } },
        updateMask: { fieldPaths: ["rewarded"] },
        updateTransforms: [{ fieldPath: "rewardedAt", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: true },
      },
      {
        update: { name: name(`referral_rewards/${referrerUid}`), fields: { lastInvitee: { stringValue: inviteeUid } } },
        updateMask: { fieldPaths: ["lastInvitee"] },
        updateTransforms: [{ fieldPath: "count", increment: { integerValue: "1" } }, { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      },
    ] }),
  });
  if (!response.ok) throw new Error(`Referral payout failed with ${response.status}.`);
}

/**
 * The caller is the inviter or the invited artist, with their own token: the rules show the
 * invite only to those two. The payout account then pays the inviter, and the rules check
 * every condition again. Never throws.
 */
export async function payReferral(callerToken: string, inviteeUid: string): Promise<ReferralResult> {
  let invite: Record<string, unknown> | null = null;
  try { invite = (await readRecord(callerToken, "invites", inviteeUid))?.data ?? null; } catch { return "none"; }
  if (!invite || invite.via !== "referral" || typeof invite.referrerUid !== "string" || !invite.referrerUid) return "none";
  if (invite.rewarded === true) return "already";
  const referrerUid = invite.referrerUid;
  try {
    if (!(await inviteeHasPage(inviteeUid))) return "not-ready";
    const login = configuredLogin();
    const session = login && await identity("signInWithPassword", login);
    if (!session) return "waiting";
    const count = await readRecord(session.idToken, "referral_rewards", referrerUid).catch(() => null);
    if (Number(count?.data.count) >= inviteRules.referralCap) return "cap";
    await commitReferral(session, referrerUid, inviteeUid);
    return "paid";
  } catch (error) {
    try { if ((await readRecord(callerToken, "invites", inviteeUid))?.data.rewarded === true) return "paid"; } catch { /* fall through */ }
    console.error("referral payout:", error instanceof Error ? error.message : "unknown");
    return "waiting";
  }
}
