// Firestore reads and writes for invites. Takes the Firestore instance so the
// rules test runs the browser's code.
import { collection, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, Timestamp, where, writeBatch, type Firestore } from "firebase/firestore";
import { inviteRules, normalizeCode, type Invite, type InviteCode } from "./model";

const asDate = (value: unknown) => (value instanceof Timestamp ? value.toDate() : value && typeof (value as Timestamp).toDate === "function" ? (value as Timestamp).toDate() : null);

function asInvite(data: Record<string, unknown>): Invite {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    inviteeUid: text(data.inviteeUid), inviteeName: text(data.inviteeName), via: data.via === "code" ? "code" : "referral",
    referrerUid: text(data.referrerUid), referrerSlug: text(data.referrerSlug), code: text(data.code),
    trialEndsAt: asDate(data.trialEndsAt), rewarded: data.rewarded === true, createdAt: asDate(data.createdAt),
  };
}

function asCode(code: string, data: Record<string, unknown>): InviteCode {
  return { code, label: String(data.label || ""), active: data.active === true, maxUses: Number(data.maxUses) || 0, uses: Number(data.uses) || 0, endsOn: String(data.endsOn || "") };
}

export function inviteStore(db: Firestore) {
  const trialEnd = () => Timestamp.fromMillis(Date.now() + inviteRules.trialDays * 86400000);
  return {
    async myInvite(uid: string) {
      const snapshot = await getDoc(doc(db, "invites", uid));
      return snapshot.exists() ? asInvite(snapshot.data()) : null;
    },

    /** The inviter's public page, by its address. */
    async referrer(slug: string) {
      const snapshot = await getDoc(doc(db, "public_profiles", slug.trim().toLowerCase()));
      const data = snapshot.data();
      return snapshot.exists() && data?.published === true ? { slug: snapshot.id, uid: String(data.ownerUid || ""), name: String(data.artistName || data.displayName || snapshot.id) } : null;
    },

    async code(code: string) {
      const clean = normalizeCode(code);
      if (!clean) return null;
      const snapshot = await getDoc(doc(db, "invite_codes", clean));
      return snapshot.exists() ? asCode(clean, snapshot.data()) : null;
    },

    async redeemReferral(uid: string, name: string, referrer: { slug: string; uid: string }) {
      // The rules accept a trial end within ten minutes of 30 days after the server clock.
      await setDoc(doc(db, "invites", uid), { inviteeUid: uid, inviteeName: name.slice(0, 80), via: "referral", referrerUid: referrer.uid, referrerSlug: referrer.slug, code: "", trialEndsAt: trialEnd(), rewarded: false, createdAt: serverTimestamp() });
    },

    async redeemCode(uid: string, name: string, code: InviteCode) {
      const batch = writeBatch(db);
      batch.set(doc(db, "invites", uid), { inviteeUid: uid, inviteeName: name.slice(0, 80), via: "code", referrerUid: "", referrerSlug: "", code: code.code, trialEndsAt: trialEnd(), rewarded: false, createdAt: serverTimestamp() });
      batch.update(doc(db, "invite_codes", code.code), { uses: increment(1) });
      await batch.commit();
    },

    async myInvitees(uid: string) {
      const snapshot = await getDocs(query(collection(db, "invites"), where("referrerUid", "==", uid)));
      return snapshot.docs.map(item => asInvite(item.data())).sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
    },

    async rewardCount(uid: string) {
      const snapshot = await getDoc(doc(db, "referral_rewards", uid));
      return snapshot.exists() ? Number(snapshot.data().count) || 0 : 0;
    },

    /** The inviter collects 5 Orbs for one invited artist who is ready. */
    async claimReward(uid: string, invite: Invite) {
      const entry = doc(collection(db, "credit_ledger"));
      const batch = writeBatch(db);
      batch.set(entry, { uid, delta: inviteRules.referralOrbs, reason: "referral", ref: invite.inviteeUid, createdAt: serverTimestamp() });
      batch.set(doc(db, "credit_wallets", uid), { balance: increment(inviteRules.referralOrbs), lastEntry: entry.id, updatedAt: serverTimestamp() }, { merge: true });
      batch.update(doc(db, "invites", invite.inviteeUid), { rewarded: true, rewardedAt: serverTimestamp() });
      batch.set(doc(db, "referral_rewards", uid), { count: increment(1), lastInvitee: invite.inviteeUid, updatedAt: serverTimestamp() }, { merge: true });
      await batch.commit();
    },

    // ---- UNFRAME campaign codes ----
    async codes() {
      const snapshot = await getDocs(collection(db, "invite_codes"));
      return snapshot.docs.map(item => asCode(item.id, item.data())).sort((a, b) => a.code.localeCompare(b.code));
    },

    async saveCode(code: InviteCode, isNew: boolean) {
      if (isNew && (await getDoc(doc(db, "invite_codes", code.code))).exists()) throw new Error("code-exists");
      const data = { label: code.label.slice(0, 80), active: code.active, maxUses: code.maxUses, endsOn: code.endsOn, updatedAt: serverTimestamp() };
      await setDoc(doc(db, "invite_codes", code.code), isNew ? { ...data, uses: 0, createdAt: serverTimestamp() } : data, { merge: !isNew });
    },
  };
}
