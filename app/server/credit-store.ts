import { createHash, randomBytes } from "node:crypto";
import { documentsUrl } from "./public-firestore";

// Every write here uses the artist's own ID token, so firestore.rules check the
// price, the balance and the ledger entry exactly as they would in the browser.

const idAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const creditLedgerId = (uid: string, requestId: string) => createHash("sha256").update(uid + "\0" + requestId).digest("hex");

export function validCreditRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}
const newId = () => Array.from(randomBytes(20), (byte) => idAlphabet[byte % idAlphabet.length]).join("");

type Wallet = { balance: number; lockedAt: Date | null; updateTime: string };

function base() {
  const url = documentsUrl();
  if (!url) throw new Error("Firestore is not configured.");
  return url;
}

const nameOf = (url: string, path: string) => `${url.slice(url.indexOf("projects/"))}/${path}`;

async function commit(idToken: string, writes: unknown[]) {
  const response = await fetch(`${base()}:commit`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ writes }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const receipt = response.ok ? await response.json().catch(() => ({})) as { writeResults?: { updateTime?: string }[] } : {};
  return { status: response.status, updateTime: receipt.writeResults?.[0]?.updateTime };
}

export async function readWallet(idToken: string, uid: string): Promise<Wallet | null> {
  const response = await fetch(`${base()}/credit_wallets/${encodeURIComponent(uid)}`, { headers: { authorization: `Bearer ${idToken}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Wallet read failed with ${response.status}.`);
  const document = await response.json() as { fields?: Record<string, { integerValue?: string; timestampValue?: string }>; updateTime: string };
  const locked = document.fields?.lockedAt?.timestampValue;
  return { balance: Number(document.fields?.balance?.integerValue ?? 0), lockedAt: locked ? new Date(locked) : null, updateTime: document.updateTime };
}

/** Holds the wallet for one tool run and returns the committed version. Null on conflict. */
export async function lockWallet(idToken: string, uid: string, wallet: Wallet) {
  const url = base();
  const { status, updateTime } = await commit(idToken, [{
    update: { name: nameOf(url, `credit_wallets/${uid}`), fields: {} },
    updateMask: { fieldPaths: [] },
    updateTransforms: [{ fieldPath: "lockedAt", setToServerValue: "REQUEST_TIME" }],
    currentDocument: { updateTime: wallet.updateTime },
  }]);
  // Use the committed wallet version, not a later read which could describe someone else's hold.
  if (status === 200 && updateTime) return updateTime;
  if (status === 403 || status === 400 || status === 409) return null;
  throw new Error(`Wallet hold failed with ${status}.`);
}

export async function unlockWallet(idToken: string, uid: string, heldVersion: string) {
  const url = base();
  await commit(idToken, [{ update: { name: nameOf(url, `credit_wallets/${uid}`), fields: {} }, updateMask: { fieldPaths: ["lockedAt"] }, currentDocument: { updateTime: heldVersion } }]).catch(() => undefined);
}

/** Takes the price off and writes the ledger line in one commit; the hold is released by the same write. */
export async function chargeWallet(idToken: string, uid: string, balance: number, cost: number, reason: string, chars: number, heldVersion: string, operationId?: string) {
  const url = base();
  const entryId = operationId || newId();
  const { status } = await commit(idToken, [
    {
      update: { name: nameOf(url, `credit_wallets/${uid}`), fields: { balance: { integerValue: String(balance - cost) }, lastEntry: { stringValue: entryId } } },
      updateMask: { fieldPaths: ["balance", "lastEntry", "lockedAt"] },
      updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      currentDocument: { updateTime: heldVersion },
    },
    {
      update: { name: nameOf(url, `credit_ledger/${entryId}`), fields: { uid: { stringValue: uid }, delta: { integerValue: String(-cost) }, reason: { stringValue: reason }, chars: { integerValue: String(chars) } } },
      updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
      currentDocument: { exists: false },
    },
  ]);
  if (status !== 200) throw new Error(`Charge failed with ${status}.`);
  return { entryId, balance: balance - cost };
}

/** A signed-in artist can read only their own listed ledger receipt. No result text is stored here. */
export async function hasCreditReceipt(idToken: string, uid: string, entryId: string): Promise<boolean> {
  const response = await fetch(`${base()}/credit_ledger/${entryId}`, {
    headers: { authorization: `Bearer ${idToken}` }, cache: "no-store", signal: AbortSignal.timeout(2700),
  });
  // Rules hide absent documents from ordinary artists; deterministic IDs are scoped to verified UID.
  if (response.status === 403 || response.status === 404) return false;
  if (!response.ok) throw new Error("Credit receipt unavailable.");
  const row = await response.json() as { fields?: { uid?: { stringValue?: string }; delta?: { integerValue?: string } } };
  return row.fields?.uid?.stringValue === uid && Number(row.fields?.delta?.integerValue) < 0;
}
