import { randomBytes } from "node:crypto";
import { documentsUrl } from "./public-firestore";

// Every write here uses the artist's own ID token, so firestore.rules check the
// price, the balance and the ledger entry exactly as they would in the browser.

const idAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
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
  return response.status;
}

export async function readWallet(idToken: string, uid: string): Promise<Wallet | null> {
  const response = await fetch(`${base()}/credit_wallets/${encodeURIComponent(uid)}`, { headers: { authorization: `Bearer ${idToken}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Wallet read failed with ${response.status}.`);
  const document = await response.json() as { fields?: Record<string, { integerValue?: string; timestampValue?: string }>; updateTime: string };
  const locked = document.fields?.lockedAt?.timestampValue;
  return { balance: Number(document.fields?.balance?.integerValue ?? 0), lockedAt: locked ? new Date(locked) : null, updateTime: document.updateTime };
}

/** Holds the wallet for one tool run. false when another run holds it. */
export async function lockWallet(idToken: string, uid: string, wallet: Wallet) {
  const url = base();
  const status = await commit(idToken, [{
    update: { name: nameOf(url, `credit_wallets/${uid}`), fields: {} },
    updateMask: { fieldPaths: [] },
    updateTransforms: [{ fieldPath: "lockedAt", setToServerValue: "REQUEST_TIME" }],
    currentDocument: { updateTime: wallet.updateTime },
  }]);
  if (status === 200) return true;
  if (status === 403 || status === 400 || status === 409) return false;
  throw new Error(`Wallet hold failed with ${status}.`);
}

export async function unlockWallet(idToken: string, uid: string) {
  const url = base();
  await commit(idToken, [{ update: { name: nameOf(url, `credit_wallets/${uid}`), fields: {} }, updateMask: { fieldPaths: ["lockedAt"] } }]).catch(() => undefined);
}

/** Takes the price off and writes the ledger line in one commit; the hold is released by the same write. */
export async function chargeWallet(idToken: string, uid: string, balance: number, cost: number, reason: string, chars: number) {
  const url = base();
  const entryId = newId();
  const status = await commit(idToken, [
    {
      update: { name: nameOf(url, `credit_wallets/${uid}`), fields: { balance: { integerValue: String(balance - cost) }, lastEntry: { stringValue: entryId } } },
      updateMask: { fieldPaths: ["balance", "lastEntry", "lockedAt"] },
      updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      currentDocument: { exists: true },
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
