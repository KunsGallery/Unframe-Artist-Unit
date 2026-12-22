"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from "firebase/auth";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { DashboardSidebar } from "../dashboard-sidebar";
import { naverCredential } from "../../login/naver-sign-in";
import { authProvider, socialProvider } from "../../login/providers";
import { SignInMethods } from "./sign-in-methods";
import { closeAccount, ClosureError } from "./close-account";

export default function AccountPage() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const social = user?.providerData.map((item) => socialProvider(item.providerId)).find(Boolean);
  // Someone who gave an address after Kakao or Naver never chose a password.
  const usesPassword = !social && (user?.providerData.some((item) => item.providerId === "password") ?? false);

  useEffect(() => { if (!loading && !user && !busy) router.replace("/login"); }, [busy, loading, router, user]);

  async function close(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !db || !agreed || busy) return;
    setBusy(true); setError("");
    try {
      if (usesPassword) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || "", password));
      else if (social?.id === "oidc.naver") await reauthenticateWithCredential(user, await naverCredential());
      else await reauthenticateWithPopup(user, authProvider(social?.id || "google.com"));
    } catch {
      setBusy(false);
      setError(usesPassword ? tx(locale, "Check your password and try again.", "비밀번호를 확인해 주세요.") : tx(locale, `${social?.en || "Google"} sign-in was not completed.`, `${social?.ko || "Google"} 로그인을 마치지 못했어요.`));
      return;
    }
    try {
      await closeAccount(user, db);
      window.location.replace("/");
    } catch (closeError) {
      setBusy(false);
      setError(closeError instanceof ClosureError && closeError.reason === "unavailable"
        ? tx(locale, "Nothing was deleted. Please try again later, or write to hello@uau.unframe.kr.", "아직 아무것도 지우지 않았어요. 잠시 후 다시 시도하거나 hello@uau.unframe.kr로 알려 주세요.")
        : tx(locale, "Your account was not fully closed. Please try again, or write to hello@uau.unframe.kr.", "탈퇴를 끝내지 못했어요. 다시 시도하거나 hello@uau.unframe.kr로 알려 주세요."));
    }
  }

  if (!user) return <main className="dashboard-page"><div className="auth-guard">{tx(locale, "Checking your account…", "계정을 확인하고 있습니다…")}</div></main>;
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="account" /><section className="dashboard-main account-page">
    <h1>{tx(locale, "My account", "내 계정")}</h1>
    <p>{user.email}</p>
    <SignInMethods user={user} locale={locale} />
    <form onSubmit={(event) => void close(event)}>
      <h2>{tx(locale, "Close my account", "회원 탈퇴")}</h2>
      <ul>
        <li>{tx(locale, "Your public page and sign-in are deleted right away. This cannot be undone.", "공개 페이지와 로그인 계정이 바로 삭제되고, 되돌릴 수 없어요.")}</li>
        <li>{tx(locale, "Any remaining membership time and credits are lost.", "남은 멤버십 기간과 크레딧은 사라져요.")}</li>
        <li>{tx(locale, "The UNFRAME team clears remaining records such as comments and uploaded files within 5 days. Inquiries are kept for 3 years, and payment records for as long as the law requires.", "댓글, 올린 파일 같은 남은 기록은 UNFRAME 운영팀이 5일 안에 지워요. 작품 문의는 3년, 결제 기록은 법에서 정한 기간 동안 보관해요.")}</li>
      </ul>
      {usesPassword && <label>{tx(locale, "Password", "비밀번호")}<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>}
      <label className="account-agree"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /> {tx(locale, "I understand, and I want to close my account.", "내용을 확인했고, 탈퇴할게요.")}</label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button button-outline" disabled={!agreed || busy || (usesPassword && !password)}>{busy ? tx(locale, "Closing…", "처리하는 중…") : tx(locale, "Close my account", "탈퇴하기")}</button>
    </form>
  </section></div></main>;
}
