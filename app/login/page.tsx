import Link from "next/link";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";
import { AuthForm } from "./auth-form";

export default function LoginPage({ searchParams }: { searchParams: { intent?: string } }) {
  const locale = getServerLocale();
  return (
    <main className="auth-page">
      <div className="auth-panel">
        <div className="auth-copy">
          <span className="auth-kicker">{tx(locale, "MY U.A.U", "MY U.A.U")}</span>
          <h1>
            {tx(
              locale,
              "Sign in to U.A.U",
              "U.A.U 로그인",
            )}
          </h1>
          <p>
            {tx(
              locale,
              "Sign in to edit your portfolio and manage inquiries.",
              "포트폴리오를 편집하고 받은 문의를 확인할 수 있습니다.",
            )}
          </p>
        </div>
        <AuthForm locale={locale} intent={searchParams.intent} />
        <p className="auth-foot">
          {tx(locale, "No account yet?", "아직 계정이 없나요?")} <Link href="/join">{tx(locale, "See how to get started", "시작 방법 보기")}</Link>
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
