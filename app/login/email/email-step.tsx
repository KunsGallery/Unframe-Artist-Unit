"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { EmailAuthProvider, linkWithCredential, sendEmailVerification } from "firebase/auth";
import { useAuth } from "../../auth-provider";
import { auth } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { loginHref, onboardingDestination } from "../login-destination";

/**
 * For people who signed in with a service that gave no address. The address joins the account
 * as an email sign-in, the same unconfirmed state as an email sign-up, and the dashboard keeps
 * asking for confirmation. Nobody learns the random password; "forgot password" can replace it.
 */
export function EmailStep({ intent, role }: { intent?: string; role?: string }) {
  const { user, loading, logout } = useAuth();
  const { locale } = useLanguage();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const again = loginHref(intent, role);
  const next = onboardingDestination(intent, role);

  useEffect(() => {
    if (loading || busy) return;
    if (!user) router.replace(again);
    else if (user.email) router.replace(next);
  }, [again, busy, loading, next, router, user]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!user || !auth || busy) return;
    setBusy(true); setError("");
    try {
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const linked = await linkWithCredential(user, EmailAuthProvider.credential(email.trim(), `Uau!${secret}`));
      auth.languageCode = locale;
      await sendEmailVerification(linked.user).catch(() => undefined);
      // A full load, so the member record is created with the new address.
      window.location.replace(next);
    } catch (caught) {
      const code = (caught as { code?: string }).code || "";
      setError(code.includes("email-already-in-use") || code.includes("credential-already-in-use")
        ? tx(locale, "This email already has an account. Sign in the way you did before, then connect this one under My account.", "이 이메일로 이미 가입한 계정이 있어요. 전에 쓰던 방법으로 로그인해 주세요.")
        : code.includes("invalid-email") ? tx(locale, "Check the email address.", "이메일 주소를 확인해 주세요.")
        : code.includes("requires-recent-login") ? tx(locale, "Too much time has passed. Please sign in again.", "시간이 지나 다시 로그인해야 해요. 아래에서 다른 방법으로 로그인을 눌러 주세요.")
        : tx(locale, "Not saved. Please try again in a moment.", "저장하지 못했어요. 잠시 후 다시 시도해 주세요."));
      setBusy(false);
    }
  }

  if (loading || !user || (user.email && !busy)) return <main className="auth-page"><div className="auth-guard">{tx(locale, "Checking your account…", "계정을 확인하고 있습니다…")}</div></main>;
  return <main className="auth-page"><section className="auth-panel email-step">
    <h1>{tx(locale, "Which email should we use?", "연락받을 이메일을 알려 주세요")}</h1>
    <p>{tx(locale, "Your sign-in did not include one. Inquiries about your work go to this address once you confirm it.", "로그인할 때 이메일을 받지 못했어요. 주소를 확인하는 메일을 보내드리고, 확인한 뒤부터 작품 문의를 이 주소로 전해드려요.")}</p>
    <form className="auth-form" onSubmit={(event) => void save(event)}><label>{tx(locale, "Email address", "이메일 주소")}<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required /></label>
      <button className="button button-blue" disabled={busy}>{busy ? tx(locale, "Saving…", "저장하는 중…") : tx(locale, "Continue", "계속하기")}</button>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="button" className="auth-reset" onClick={() => void logout().then(() => router.replace(again))}>{tx(locale, "Sign in another way", "다른 방법으로 로그인")}</button></form>
  </section></main>;
}
