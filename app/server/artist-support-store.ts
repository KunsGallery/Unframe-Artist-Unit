import { getFirestoreServerToken } from "./firebase-admin";
import { documentsUrl } from "./public-firestore";
import type { Data } from "../artist-support/model";

type Value = { stringValue?: string; booleanValue?: boolean; integerValue?: string; timestampValue?: string; mapValue?: { fields?: Record<string, Value> } };
type WireDoc = { name: string; fields?: Record<string, Value> };
function decode(v: Value): unknown {
  if (v.mapValue) return fields(v.mapValue.fields);
  return v.stringValue ?? v.booleanValue ?? (v.integerValue !== undefined ? Number(v.integerValue) : v.timestampValue);
}
function fields(values: Record<string, Value> = {}): Data {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, decode(value)]));
}
function encode(value: string | boolean | number): Value {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  throw new Error("Unsupported Firestore field");
}
type Flat = Record<string, string | boolean | number>;
type Equality = { field: string; value: string | boolean };
type ListQuery = { limit: number; equal?: Equality; recent?: boolean };
export type SupportRow = { id: string; data: Data };
type Write = { path: string; values: Flat; create?: boolean; merge?: boolean };
type Read = { read(path: string): Promise<Data | null> };
type Tx = Read & { write(write: Write): void };
export interface SupportStore extends Read {
  list(collection: string, options: ListQuery): Promise<SupportRow[]>;
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

export async function openArtistSupportStore(): Promise<SupportStore> {
  const base = documentsUrl();
  if (!base) throw new Error("Artist support is not configured");
  const token = await getFirestoreServerToken();
  const root = base.slice(base.indexOf("/projects/") + 1);
  const headers = { "content-type": "application/json", authorization: `Bearer ${token}` };
  const io = (url: string, body?: unknown) => fetch(url, { headers, signal: AbortSignal.timeout(4000), cache: "no-store", ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  const read = async (path: string, transaction?: string) => {
    if (transaction) {
      // Send the token in the body: the Firestore emulator's REST query-string
      // transcoder does not handle the transaction field's bytes type.
      const response = await io(base + ":batchGet", { transaction, documents: [root + "/" + path] });
      if (!response.ok) throw new Error("Artist support transaction read failed");
      const [row] = await response.json() as Array<{ found?: WireDoc; missing?: string }>;
      if (row?.found) return fields(row.found.fields);
      if (row?.missing) return null;
      throw new Error("Artist support transaction read incomplete");
    }
    const response = await io(base + "/" + path.split("/").map(encodeURIComponent).join("/"));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Artist support read failed");
    return fields((await response.json() as WireDoc).fields);
  };
  return {
    read,
    async list(collection, { limit, equal, recent }) {
      const structuredQuery = { from: [{ collectionId: collection }], limit,
        ...(equal ? { where: { fieldFilter: { field: { fieldPath: equal.field }, op: "EQUAL", value: encode(equal.value) } } } : {}),
        ...(recent ? { orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }] } : {}),
      };
      const response = await io(base + ":runQuery", { structuredQuery });
      if (!response.ok) throw new Error("Artist support list failed");
      const docs = await response.json() as Array<{ document?: WireDoc }>;
      return docs.flatMap(({ document }) => {
        const id = document?.name?.split("/").pop();
        return id && document ? [{ id, data: fields(document.fields) }] : [];
      });
    },
    async transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
      // Transaction covers membership and event reads too: revocations or closing
      // an event cannot race against accepting a request.
      for (let attempt = 0; attempt < 3; attempt++) {
        const begin = await io(base + ":beginTransaction", { options: { readWrite: {} } });
        if (!begin.ok) throw new Error("Artist support unavailable");
        const { transaction } = await begin.json() as { transaction?: string };
        if (!transaction) throw new Error("Artist support transaction missing");
        const staged: Write[] = [];
        try {
          const result = await work({ read: (path) => read(path, transaction), write: (write) => staged.push(write) });
          const writes = staged.map(({ path, values, create, merge }) => ({
            update: { name: root + "/" + path, fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, encode(value)])) },
            ...(merge ? { updateMask: { fieldPaths: Object.keys(values) }, currentDocument: { exists: true } } : {}),
            ...(create ? { currentDocument: { exists: false } } : {}),
          }));
          if (!writes.length) {
            await io(base + ":rollback", { transaction }).catch(() => undefined);
            return result;
          }
          const commit = await io(base + ":commit", { transaction, writes });
          if (commit.ok) return result;
          const reply = await commit.json().catch(() => ({})) as { error?: { status?: string } };
          if (["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"].includes(reply.error?.status ?? "")) {
            await io(base + ":rollback", { transaction }).catch(() => undefined);
            continue;
          }
          throw new Error("Artist support write failed");
        } catch (error) {
          await io(base + ":rollback", { transaction }).catch(() => undefined);
          throw error;
        }
      }
      throw new Error("Artist support transaction conflicted");
    },
  };
}
