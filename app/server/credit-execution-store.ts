import { getFirestoreServerToken } from "./firebase-admin";
import { documentsUrl } from "./public-firestore";
import type { CreditExecutionStore, CreditSnapshot } from "./credit-execution";

type WireValue = { stringValue?: string; integerValue?: string; timestampValue?: string };
const encode = (value: string | number | Date): WireValue => value instanceof Date ? { timestampValue: value.toISOString() } :
  typeof value === "number" ? { integerValue: String(value) } : { stringValue: value };

export async function openCreditExecutionStore(): Promise<CreditExecutionStore> {
  const base = documentsUrl();
  if (!base) throw new Error("credit_execution_project_missing");
  const token = await getFirestoreServerToken();
  const headers = { "content-type": "application/json", authorization: "Bearer " + token };
  const root = base.slice(base.indexOf("/projects/") + 1);
  return {
    async read(path: string): Promise<CreditSnapshot | null> {
      const response = await fetch(base + "/" + path.split("/").map(encodeURIComponent).join("/"), {
        headers, cache: "no-store", signal: AbortSignal.timeout(2300),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("credit_execution_read_failed");
      const wire = await response.json() as { fields?: Record<string, WireValue>; updateTime?: string };
      if (!wire.updateTime) throw new Error("credit_execution_version_missing");
      const data: CreditSnapshot["data"] = {};
      for (const [key, value] of Object.entries(wire.fields || {})) {
        if (value.stringValue !== undefined) data[key] = value.stringValue;
        else if (value.integerValue !== undefined) data[key] = Number(value.integerValue);
        else if (value.timestampValue !== undefined) data[key] = new Date(value.timestampValue);
      }
      return { data, updateTime: wire.updateTime };
    },
    async commit(changes) {
      const writes = changes.map(({ path, before, data, merge, timestamp }) => ({
        update: { name: root + "/" + path, fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encode(value)])) },
        ...(merge ? { updateMask: { fieldPaths: Object.keys(data) } } : {}),
        ...(timestamp ? { updateTransforms: [{ fieldPath: timestamp, setToServerValue: "REQUEST_TIME" }] } : {}),
        currentDocument: before ? { updateTime: before.updateTime } : { exists: false },
      }));
      const response = await fetch(base + ":commit", {
        method: "POST", headers, body: JSON.stringify({ writes }), cache: "no-store", signal: AbortSignal.timeout(2300),
      });
      if (response.ok) return true;
      const { error } = await response.json().catch(() => ({})) as { error?: { status?: string; message?: string } };
      if (["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS", "NOT_FOUND"].includes(error?.status || "") || response.status === 409) return false;
      throw new Error("credit_execution_commit_failed");
    },
  };
}
