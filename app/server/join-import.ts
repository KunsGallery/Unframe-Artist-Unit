// Asks join.unframe.kr for the signed-in artist's own details. The artist's U.A.U
// token travels with the question and join checks it itself, so no key is shared.
const joinImportUrl = "https://join.unframe.kr/.netlify/functions/uau-import";

export type JoinAnswer = { status: number; body: Record<string, unknown> };

export async function askJoin(idToken: string, body: Record<string, unknown>, fetcher: typeof fetch = fetch): Promise<JoinAnswer> {
  const response = await fetcher(joinImportUrl, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000),
    headers: { authorization: `Bearer ${idToken}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!answer) throw new Error(`join answered ${response.status}.`);
  return { status: response.status, body: answer };
}

/** Only the store join signs its links for, or its public one. */
export function isJoinFile(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.port
      && (/^([a-z0-9-]+\.)?[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(url.hostname) || url.hostname === "pub-df8c93bf6e604f3194a32f69bcdb0e90.r2.dev");
  } catch { return false; }
}
