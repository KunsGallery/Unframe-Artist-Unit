type Pending = { fingerprint: string; id: string; createdAt: number };
const lifetime = 24 * 60 * 60 * 1000;
const sessionKey = (uid: string) => "uau:credit-pending:v1:" + uid;
let inMemory: { uid: string; entries: Pending[] } | undefined;

function pending(uid: string): Pending[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(sessionKey(uid)) || "[]") as Pending[];
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => Boolean(item) && typeof item.fingerprint === "string" && typeof item.id === "string" &&
      typeof item.createdAt === "number" && Date.now() - item.createdAt < lifetime).slice(0, 12);
  } catch { return inMemory?.uid === uid ? inMemory.entries : []; }
}

function save(uid: string, entries: Pending[]) {
  inMemory = { uid, entries: entries.slice(0, 12) };
  try { sessionStorage.setItem(sessionKey(uid), JSON.stringify(inMemory.entries)); } catch {}
}

export async function creditRequest(uid: string, tool: string, input: Record<string, string>) {
  const content = JSON.stringify([tool, Object.entries(input).sort(([a], [b]) => a.localeCompare(b))]);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
  const fingerprint = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
  const entries = pending(uid);
  const old = entries.find(item => item.fingerprint === fingerprint);
  if (old) return old.id;
  const id = crypto.randomUUID();
  save(uid, [{ fingerprint, id, createdAt: Date.now() }, ...entries]);
  return id;
}

export function clearCreditRequest(uid: string, requestId: string) {
  save(uid, pending(uid).filter(item => item.id !== requestId));
}
