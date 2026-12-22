// Reads and writes single records with the signed-in person's own ID token, so
// firestore.rules decide exactly as they would in the browser.
import { decode, documentsUrl, type Value } from "./public-firestore";

export type StoredRecord = { data: Record<string, unknown>; updateTime: string };
export class RecordConflict extends Error {}

const address = (collection: string, id: string) => {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  return `${base}/${collection}/${encodeURIComponent(id)}`;
};

export function encode(value: unknown): Value {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (value && typeof value === "object") return { mapValue: { fields: Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => [key, encode(item)])) } };
  return { nullValue: null };
}

export async function readRecord(idToken: string, collection: string, id: string): Promise<StoredRecord | null> {
  const response = await fetch(address(collection, id), { headers: { authorization: `Bearer ${idToken}` }, cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${collection} read failed with ${response.status}.`);
  const body = await response.json() as { fields?: Record<string, Value>; updateTime?: string };
  return { data: decode({ mapValue: { fields: body.fields } }) as Record<string, unknown>, updateTime: body.updateTime || "" };
}

/**
 * `expected` is the version read before, or null when the record must not exist yet.
 * The condition travels in a commit body, the form the other money and receipt
 * writes already use; the emulator ignores it when it is put in the address.
 */
export async function writeRecord(idToken: string, collection: string, id: string, data: Record<string, unknown>, expected?: string | null) {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  const name = `${base.slice(base.indexOf("projects/"))}/${collection}/${id}`;
  const write = { update: { name, fields: encode(data).mapValue?.fields || {} }, ...(expected === undefined ? {} : { currentDocument: expected === null ? { exists: false } : { updateTime: expected } }) };
  const response = await fetch(`${base}:commit`, { method: "POST", headers: { authorization: `Bearer ${idToken}`, "content-type": "application/json" }, body: JSON.stringify({ writes: [write] }), cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (response.ok) return;
  const { error } = await response.json().catch(() => ({})) as { error?: { status?: string } };
  if (error?.status === "FAILED_PRECONDITION" || error?.status === "ALREADY_EXISTS") throw new RecordConflict();
  throw new Error(`${collection} write failed with ${response.status}.`);
}

/** Changes only the named fields of a record that already exists. */
export async function patchRecord(idToken: string, collection: string, id: string, data: Record<string, unknown>) {
  const query = new URLSearchParams([...Object.keys(data).map((key) => ["updateMask.fieldPaths", key]), ["currentDocument.exists", "true"]]);
  const response = await fetch(`${address(collection, id)}?${query}`, { method: "PATCH", headers: { authorization: `Bearer ${idToken}`, "content-type": "application/json" }, body: JSON.stringify({ fields: encode(data).mapValue?.fields || {} }), cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`${collection} update failed with ${response.status}.`);
}

export async function removeRecord(idToken: string, collection: string, id: string) {
  const response = await fetch(address(collection, id), { method: "DELETE", headers: { authorization: `Bearer ${idToken}` }, cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`${collection} delete failed with ${response.status}.`);
}
