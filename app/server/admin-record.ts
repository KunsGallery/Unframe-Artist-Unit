import { documentsUrl } from "./public-firestore";

// Reads admins/{uid} with that user's own ID token; firestore.rules let each
// account read its own record. Returns null when there is no admin record.
export async function readAdminRecord(idToken: string, uid: string): Promise<{ active?: boolean; role?: string } | null> {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  const response = await fetch(`${base}/admins/${encodeURIComponent(uid)}`, {
    headers: { authorization: `Bearer ${idToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 403 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Admin lookup failed with ${response.status}.`);
  const { fields } = await response.json() as { fields?: { active?: { booleanValue?: boolean }; role?: { stringValue?: string } } };
  return { active: fields?.active?.booleanValue, role: fields?.role?.stringValue };
}
