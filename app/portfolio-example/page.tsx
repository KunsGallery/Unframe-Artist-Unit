import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";

export const metadata = { robots: { index: false } };
const works = [
  { file: "study-1.jpg", en: "Surface Study 01", ko: "표면 연구 01" },
  { file: "study-2.jpg", en: "Surface Study 02", ko: "표면 연구 02" },
];

export default function PortfolioExamplePage() {
  const locale = getServerLocale();
  return (
    <main className="page-wrap inner-page">
      <header className="public-record-heading uau-intro">
        <span className="connection-example-label">{tx(locale, "Fictional portfolio example", "가상의 포트폴리오 예시")}</span>
        <h1>{tx(locale, "Artist A", "작가 A")}</h1>
        <p>{tx(locale, "Studies of surface and texture, presented as a sample artist portfolio.", "표면과 질감을 관찰한 작업을 모은 예시 포트폴리오입니다.")}</p>
      </header>
      <section aria-labelledby="example-works">
        <h2 id="example-works">{tx(locale, "Selected works", "대표작")}</h2>
        <ul className="uau-portfolio-preview">
          {works.map((work) => <li key={work.file}><figure>
            <img src={`/assets/portfolio-example/${work.file}`} alt="" loading="lazy" />
            <figcaption><strong>{work[locale]}</strong><span>{tx(locale, "Sample image", "예시 이미지")}</span></figcaption>
          </figure></li>)}
        </ul>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "Exhibitions & projects", "전시와 프로젝트")}</h2>
        <div><p>{tx(locale, "Surface Notes · Group exhibition", "《표면의 기록》 · 단체전")}</p>
          <p>{tx(locale, "Field Notes · Collaborative booklet", "《채집 노트》 · 공동 제작 소책자")}</p>
          <Link href="/about" className="text-link">{tx(locale, "Read the example story", "가상 전시 이야기 보기")} <ArrowUpRight size={16} /></Link></div>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "Create your own page", "내 포트폴리오 만들기")}</h2>
        <div><p>{tx(locale, "Add contact preferences to your own portfolio so visitors can reach out about work or collaboration.", "내 포트폴리오에는 작품과 협업 문의를 받을 항목을 설정할 수 있습니다.")}</p>
          <Link className="button button-blue" href="/dashboard/profile">{tx(locale, "Open portfolio editor", "포트폴리오 편집 시작")} <ArrowUpRight size={16} /></Link></div>
      </section>
    </main>
  );
}
