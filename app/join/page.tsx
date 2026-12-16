import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";

export default function JoinPage() {
  const locale = getServerLocale();
  return (
    <main className="page-wrap inner-page">
      <header className="public-record-heading uau-intro">
        <h1>{tx(locale, "Take part in U.A.U", "U.A.U 참여 안내")}</h1>
        <p>{tx(locale, "Create a portfolio, or apply to take part in the artist crew.", "작품을 소개할 포트폴리오를 만들거나 U.A.U 크루에 지원할 수 있습니다.")}</p>
      </header>
      <section id="portfolio" className="uau-editorial-row">
        <h2>{tx(locale, "Create a portfolio", "포트폴리오 만들기")}</h2>
        <div>
          <p>{tx(locale, "Create a free artist account, add your bio and works, and preview your page. Publish it when you are ready and share the link with anyone.", "무료 작가 계정을 만들고 소개와 작품을 등록하세요. 미리보기로 확인한 뒤 페이지를 공개하면 누구에게나 링크를 공유할 수 있습니다.")}</p>
          <Link className="button button-join" href="/dashboard/profile">{tx(locale, "Open portfolio editor", "포트폴리오 편집 시작")} <ArrowUpRight size={16} /></Link>
          <Link className="text-link" href="/portfolio-example">{tx(locale, "View a sample", "포트폴리오 예시 보기")} <ArrowUpRight size={16} /></Link>
          <Link className="text-link" href="/recruit">{tx(locale, "Why join as one of the first artists", "첫 작가 모집 안내 보기")} <ArrowUpRight size={16} /></Link>
        </div>
      </section>
      <section id="crew" className="uau-editorial-row">
        <h2>{tx(locale, "Apply to the crew", "U.A.U 크루 지원")}</h2>
        <div>
          <p>{tx(locale, "Publish your portfolio and submit a crew application from your dashboard. UNFRAME reviews your work and artist information before confirming crew status.", "포트폴리오를 공개한 뒤 대시보드에서 크루에 지원하세요. UNFRAME이 작가 정보와 작업을 검토해 합류 여부를 안내합니다.")}</p>
          <Link className="text-link" href="/dashboard#crew">{tx(locale, "Open crew application", "크루 지원 열기")} <ArrowUpRight size={16} /></Link>
        </div>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "Paid membership", "유료 멤버십")}</h2>
        <div><p>{tx(locale, "See the paid plan and its current benefits. UNFRAME reviews crew applications independently.", "유료 플랜과 현재 제공되는 혜택을 확인하세요. 크루 합류는 UNFRAME의 별도 검토를 거칩니다.")}</p>
          <Link className="text-link" href="/membership">{tx(locale, "View membership", "멤버십 안내")} <ArrowUpRight size={16} /></Link></div>
      </section>
    </main>
  );
}
