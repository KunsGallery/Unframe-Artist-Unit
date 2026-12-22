import Link from "next/link";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";
import { AuthForm } from "./auth-form";

export default function LoginPage({ searchParams }: { searchParams: { intent?: string; mode?: string; role?: string } }) {
  const locale = getServerLocale();
  return (
    <main className="auth-page">
      <div className="auth-panel">
        <AuthForm locale={locale} intent={searchParams.intent} role={searchParams.role} startWithSignup={searchParams.mode === "signup" || searchParams.intent === "portfolio"} />
        <p className="auth-foot">
          {tx(locale, "New to U.A.U?", "U.A.U가 처음인가요?")} <Link href="/join">{tx(locale, "See how to get started", "시작 방법 보기")}</Link>
        </p>
      </div>
      <div className="auth-aside">
        <span>u.a.u</span>
        <p>
          {tx(
            locale,
            "Artist crew and portfolios by UNFRAME.",
            "UNFRAME의 아티스트 크루와 작가 포트폴리오.",
          )}
        </p>
      </div>
    </main>
  );
}
