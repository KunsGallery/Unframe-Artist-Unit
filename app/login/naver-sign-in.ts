import { OAuthProvider, type OAuthCredential } from "firebase/auth";
import { naverClientId } from "./naver-client-id";

// Firebase cannot finish Naver's code flow by itself: it also asks Naver for the profile and
// expects `sub` in it, which Naver leaves out ("'sub' in ID Token does not match 'sub' in
// UserInfo response"). So U.A.U fetches Naver's signed ID token and hands that to Firebase,
// which checks the signature and audience as usual. No client secret is involved: the Naver app
// has Public Client on and every request carries a PKCE verifier.
const channelName = "uau-naver", pendingKey = "uau-naver-pending", resultKey = "uau-naver-result";

type Pending = { state: string; verifier: string; back: string };
export type NaverAnswer = { state: string; code: string; error: string };
const fail = (code: string) => Object.assign(new Error(code), { code });

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...Array.from(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function authorizeUrl(state: string, verifier: string) {
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return `https://nid.naver.com/oauth2/authorize?${new URLSearchParams({
    response_type: "code", client_id: naverClientId, redirect_uri: `${window.location.origin}/login/naver`, scope: "openid",
    state, code_challenge: challenge, code_challenge_method: "S256",
  })}`;
}

async function credentialFrom(answer: NaverAnswer, pending: Pick<Pending, "state" | "verifier">): Promise<OAuthCredential> {
  if (answer.error === "access_denied") throw fail("auth/popup-closed-by-user");
  if (!answer.code || answer.state !== pending.state) throw fail(`naver/${answer.error || "state-mismatch"}`);
  const response = await fetch("/api/naver-token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: answer.code, state: answer.state, verifier: pending.verifier }) });
  const body = await response.json().catch(() => ({})) as { idToken?: string; error?: string };
  if (!body.idToken) throw fail(`naver/${body.error || "no-token"}`);
  return new OAuthProvider("oidc.naver").credential({ idToken: body.idToken });
}

/** Opens Naver in a small window. Call it straight from a click, or the browser blocks the window. */
export async function naverCredential(): Promise<OAuthCredential> {
  const popup = window.open("", "uau-naver", "popup,width=500,height=640");
  if (!popup) throw fail("auth/popup-blocked");
  const pending = { state: `p.${random()}`, verifier: random() };
  const channel = new BroadcastChannel(channelName);
  let watch = 0;
  try {
    const answer = new Promise<NaverAnswer>((resolve, reject) => {
      channel.onmessage = (event: MessageEvent<NaverAnswer>) => { if (event.data?.state === pending.state) resolve(event.data); };
      // The answer can arrive just after the window closes.
      watch = window.setInterval(() => { if (popup.closed) { window.clearInterval(watch); window.setTimeout(() => reject(fail("auth/popup-closed-by-user")), 1500); } }, 500);
    });
    answer.catch(() => undefined);
    popup.location.href = await authorizeUrl(pending.state, pending.verifier);
    return await credentialFrom(await answer, pending);
  } finally {
    window.clearInterval(watch); channel.close();
    if (!popup.closed) popup.close();
  }
}

/** For browsers without pop-ups: the whole page goes to Naver and comes back to where it was. */
export async function redirectToNaver() {
  const pending: Pending = { state: `r.${random()}`, verifier: random(), back: window.location.pathname + window.location.search };
  window.sessionStorage.setItem(pendingKey, JSON.stringify(pending));
  window.location.assign(await authorizeUrl(pending.state, pending.verifier));
}

/** /login/naver: passes Naver's answer to the page that asked for it. */
export function receiveNaverAnswer(search: string) {
  const query = new URLSearchParams(search);
  const answer: NaverAnswer = { state: query.get("state") || "", code: query.get("code") || "", error: query.get("error") || "" };
  if (answer.state.startsWith("p.")) {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(answer); channel.close();
    window.close();
    return;
  }
  const pending = JSON.parse(window.sessionStorage.getItem(pendingKey) || "null") as Pending | null;
  if (pending) window.sessionStorage.setItem(resultKey, JSON.stringify(answer));
  window.location.replace(pending?.back || "/login");
}

/** The credential from a finished redirect, once. */
export async function naverRedirectCredential(): Promise<OAuthCredential | null> {
  const result = window.sessionStorage.getItem(resultKey), pending = window.sessionStorage.getItem(pendingKey);
  if (!result || !pending) return null;
  window.sessionStorage.removeItem(resultKey); window.sessionStorage.removeItem(pendingKey);
  return credentialFrom(JSON.parse(result) as NaverAnswer, JSON.parse(pending) as Pending);
}
