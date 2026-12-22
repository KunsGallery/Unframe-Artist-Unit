type Input = { code?: unknown; state?: unknown; verifier?: unknown };
const text = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max ? value : "";

/** Swaps Naver's one-time code for its signed ID token. Only the ID token goes back; the access token is dropped. */
export async function exchangeNaverCode(input: Input | null | undefined, origin: string, clientId: string, send: typeof fetch = fetch): Promise<{ status: number; body: { idToken?: string; error?: string } }> {
  const code = text(input?.code, 1000), state = text(input?.state, 200), verifier = text(input?.verifier, 128);
  if (!code || !state || !verifier || !/^https?:\/\/[^/]+$/.test(origin)) return { status: 400, body: { error: "bad-request" } };
  const response = await send("https://nid.naver.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, code, state, code_verifier: verifier, redirect_uri: `${origin}/login/naver` }).toString(),
  });
  const data = await response.json().catch(() => ({})) as { id_token?: string; error?: string };
  if (typeof data.id_token === "string" && data.id_token) return { status: 200, body: { idToken: data.id_token } };
  return { status: 502, body: { error: /^[a-z_]{1,40}$/.test(data.error || "") ? data.error : "no-token" } };
}
