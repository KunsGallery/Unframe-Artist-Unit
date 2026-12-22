import { GoogleAuthProvider, OAuthProvider } from "firebase/auth";

// Kakao and Naver sign in through Firebase's OpenID Connect providers. Until Naver approves the
// app only its registered testers can sign in, so its button shows only on /login?naver=test
// (docs/social-login-setup.md). After approval set NEXT_PUBLIC_LOGIN_NAVER to 1.
const all = [
  { id: "google.com", key: "google", ko: "Google", en: "Google", on: true },
  { id: "oidc.kakao", key: "kakao", ko: "카카오", en: "Kakao", on: true },
  { id: "oidc.naver", key: "naver", ko: "네이버", en: "Naver", on: process.env.NEXT_PUBLIC_LOGIN_NAVER === "1" },
] as const;

export type SocialProvider = (typeof all)[number];
export const socialProviders = all.filter((item) => item.on);
/** The buttons for the login page, with Naver added on the test address. */
export const loginProviders = (search: string) => new URLSearchParams(search).get("naver") === "test" ? all.filter((item) => item.on || item.key === "naver") : socialProviders;
/** What Firebase said went wrong, for the test address. Tokens, codes and addresses are masked. */
export function errorDetail(error: unknown) {
  const { code = "", message = "", customData } = (error || {}) as { code?: string; message?: string; customData?: { message?: string } };
  return [code, message, customData?.message].filter(Boolean).join(" · ")
    .replace(/[^\s"'<>=]+@[^\s"'<>&]+/g, "[email]").replace(/[A-Za-z0-9_\-+%~]{20,}/g, "[…]").slice(0, 700);
}
export const socialProvider = (id: string) => all.find((item) => item.id === id);

export function authProvider(id: SocialProvider["id"]) {
  if (id === "google.com") {
    const google = new GoogleAuthProvider();
    google.setCustomParameters({ prompt: "select_account" });
    return google;
  }
  const provider = new OAuthProvider(id);
  if (id === "oidc.kakao") provider.addScope("account_email");
  return provider;
}

const lastKey = "uau-last-login";
/** The method used last on this device, so people do not open a second account by mistake. */
export function rememberLogin(key: string) { try { window.localStorage.setItem(lastKey, key); } catch { /* storage is off */ } }
export function lastLogin() { try { return window.localStorage.getItem(lastKey) || ""; } catch { return ""; } }
