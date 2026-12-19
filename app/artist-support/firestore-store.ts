import { collection, doc, getDocFromServer, getDocsFromServer, limit as limitTo, orderBy, query, runTransaction, serverTimestamp, Timestamp, where, type Firestore } from "firebase/firestore";
import { serverTime, SupportError, type Data, type Flat, type SupportStore } from "./model";

// Reads and writes as the signed-in user. firestore.rules decide what is allowed;
// the checks in service.ts only exist to explain a refusal.

function decode(data: Data): Data {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value instanceof Timestamp ? value.toDate().toISOString() : value]));
}
function encode(values: Flat) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === serverTime ? serverTimestamp() : value]));
}
async function explained<T>(work: Promise<T>): Promise<T> {
  try { return await work; }
  catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === "permission-denied") throw new SupportError("denied");
    if (code === "unauthenticated") throw new SupportError("signin");
    throw error;
  }
}

// Server reads only: an offline cache would look like an empty schedule.
export function firestoreSupportStore(db: Firestore): SupportStore {
  return {
    async read(path) {
      const row = await explained(getDocFromServer(doc(db, path)));
      return row.exists() ? decode(row.data()) : null;
    },
    async list(name, { limit, equal, recent }) {
      const rows = await explained(getDocsFromServer(query(collection(db, name),
        ...(equal ? [where(equal.field, "==", equal.value)] : []),
        ...(recent ? [orderBy("createdAt", "desc")] : []),
        limitTo(limit))));
      return rows.docs.map(row => ({ id: row.id, data: decode(row.data()) }));
    },
    async transaction(work) {
      const run = () => explained(runTransaction(db, tx => work({
        async read(path) {
          const row = await tx.get(doc(db, path));
          return row.exists() ? decode(row.data()) : null;
        },
        write({ path, values, merge }) {
          if (merge) tx.update(doc(db, path), encode(values));
          else tx.set(doc(db, path), encode(values));
        },
      })));
      // When someone else commits first, the rules can refuse the stale write before
      // Firestore reports a conflict. Reading again tells a lost race from a real refusal.
      return run().catch(error => {
        if (error instanceof SupportError && error.code === "denied") return run();
        throw error;
      });
    },
  };
}
