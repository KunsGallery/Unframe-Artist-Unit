"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getAdditionalUserInfo,
  getRedirectResult,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { firebaseConfigured, auth, db } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";
import { emailStep, loginDestination, onboardingDestination } from "./login-destination";
import { naverCredential, naverRedirectCredential, redirectToNaver } from "./naver-sign-in";
import { authProvider, errorDetail, lastLogin, loginProviders, rememberLogin, socialProvider, socialProviders, type SocialProvider } from "./providers";

const errorCode = (error: unknown) => (error as { code?: string } | null)?.code || (error instanceof Error ? error.message : "");

export function SocialLoginButtons({ locale, intent, role }: { locale: Locale; intent?: string; role?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState("");
  const [items, setItems] = useState<readonly SocialProvider[]>(socialProviders);

  async function routeAfterAuth(credential: UserCredential) {
    const { user } = credential;
    const used = socialProvider(credential.providerId || "");
    if (used) rememberLogin(used.key);
    // Naver gives no address, and Kakao only when the person agrees to share it.
    if (!user.email) { router.replace(emailStep(intent, role)); return; }
    if (getAdditionalUserInfo(credential)?.isNewUser) {
      router.replace(onboardingDestination(intent, role));
      return;
    }
    if (!db) {
      router.replace(loginDestination(intent));
      return;
    }
    try {
      const profile = await getDoc(doc(db, "users", user.uid));
      router.replace(profile.data()?.onboardingCompleted === true ? loginDestination(intent) : onboardingDestination(intent, role));
    } catch {
      router.replace(loginDestination(intent));
    }
  }

  function explain(caught: unknown, name = tx(locale, "Social", "소셜")) {
    const code = errorCode(caught);
    if (code.includes("popup-closed-by-user") || code.includes("cancelled-popup-request")) return tx(locale, `The ${name} sign-in window was closed.`, `${name} 로그인 창이 닫혔습니다.`);
    if (code.includes("account-exists-with-different-credential") || code.includes("email-already-in-use")) return tx(locale, "This email already has an account. Sign in the way you did before, then connect this one under My account.", "이 이메일로 이미 가입한 계정이 있어요. 전에 쓰던 방법으로 로그인한 뒤 ‘내 계정’에서 연결해 주세요.");
    return tx(locale, `${name} sign-in could not be completed. Please try again.`, `${name} 로그인을 완료하지 못했습니다. 다시 시도해 주세요.`);
  }

  /** The test address also shows what went wrong underneath. */
  const describe = (caught: unknown, name: string) => explain(caught, name) + (loginProviders(window.location.search) === socialProviders ? "" : ` [${errorDetail(caught)}]`);

  useEffect(() => {
    setLast(lastLogin());
    setItems(loginProviders(window.location.search));
    if (!auth || !firebaseConfigured) return;
    const current = auth;
    getRedirectResult(current)
      .then((result) => { if (result) return routeAfterAuth(result); })
      .catch((caught) => setError(explain(caught)));
    naverRedirectCredential()
      .then(async (credential) => { if (credential) await routeAfterAuth(await signInWithCredential(current, credential)); })
      .catch((caught) => setError(describe(caught, tx(locale, "Naver", "네이버"))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, router, intent, role]);

  async function signIn(item: SocialProvider) {
    if (!auth || !firebaseConfigured) {
      setError(tx(locale, "Firebase is not configured yet.", "Firebase 설정이 아직 완료되지 않았습니다."));
      return;
    }
    setPending(true);
    setError(null);
    const naver = item.id === "oidc.naver";
    const provider = authProvider(item.id);
    try {
      try {
        await routeAfterAuth(naver ? await signInWithCredential(auth, await naverCredential()) : await signInWithPopup(auth, provider));
      } catch (caught) {
        const code = errorCode(caught);
        if (!code.includes("popup-blocked") && !code.includes("operation-not-supported-in-this-environment")) throw caught;
        if (naver) await redirectToNaver(); else await signInWithRedirect(auth, provider);
      }
    } catch (caught) {
      setError(describe(caught, tx(locale, item.en, item.ko)));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="auth-providers" aria-label={tx(locale, "Social login options", "소셜 로그인 선택")}>
        {items.map((item) => (
          <button className="button button-outline auth-provider" data-auth-provider={item.key} disabled={pending} type="button" key={item.id} onClick={() => void signIn(item)}>
            <span className={`auth-provider-mark auth-provider-mark-${item.key}`} aria-hidden="true">{item.key === "kakao" ? <svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 4C6.8 4 2.6 7.3 2.6 11.4c0 2.6 1.7 4.9 4.3 6.2l-.9 3.3c-.1.4.3.6.6.4l3.9-2.6c.5.1 1 .1 1.5.1 5.2 0 9.4-3.3 9.4-7.4S17.2 4 12 4z" /></svg> : item.en.slice(0, 1)}</span>
            {tx(locale, `Continue with ${item.en}`, `${item.ko}로 계속하기`)}
            {last === item.key && <span className="auth-provider-last">{tx(locale, "Last used", "최근 사용")}</span>}
          </button>
        ))}
      </div>
      {error && <p className="auth-error" role="alert" style={{ overflowWrap: "anywhere" }}>{error}</p>}
    </>
  );
}
