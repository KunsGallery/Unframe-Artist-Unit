import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ConnectionExample } from "../connections/connection-example";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";

export default function AboutPage() {
  const locale = getServerLocale();
  return (
    <main className="page-wrap inner-page">
      <header className="public-record-heading uau-intro">
        <h1>{tx(locale, "About U.A.U", "U.A.U 소개")}</h1>
        <p>{tx(locale, "U.A.U is an artist crew organized by UNFRAME around gallery exhibitions and projects. It also gives artists a public page for their own work.", "U.A.U는 UNFRAME이 갤러리 전시와 프로젝트를 중심으로 운영하는 아티스트 크루입니다. 작가가 자신의 작품과 이력을 소개하는 포트폴리오도 만들 수 있습니다.")}</p>
      </header>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "The gallery and the crew", "갤러리와 크루")}</h2>
        <div><p>{tx(locale, "The gallery introduces artists through exhibitions and projects. Each record credits the gallery, participating artists and works where those details are available.", "갤러리는 전시와 프로젝트를 통해 작가를 소개합니다. 전시 기록에서는 함께한 작가와 공개된 출품작을 볼 수 있습니다.")}</p>
          <Link className="text-link" href="/galleries">{tx(locale, "Browse gallery records", "갤러리 기록 보기")} <ArrowUpRight size={16} /></Link></div>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "A public page for your work", "작가의 공개 포트폴리오")}</h2>
        <div><p>{tx(locale, "Publish your work, biography and exhibition history on a page you can share. Crew applications are reviewed separately by UNFRAME.", "작품과 소개, 전시 이력을 한 페이지에 담아 공유할 수 있습니다. 크루 지원은 UNFRAME이 별도로 검토합니다.")}</p>
          <Link className="text-link" href="/join">{tx(locale, "Portfolio and crew participation", "포트폴리오와 크루 참여 안내")} <ArrowUpRight size={16} /></Link></div>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "Preparing an exhibition", "전시를 준비하는 작가에게")}</h2>
        <div>
          <p>{tx(locale, "Choose works from your portfolio to make an exhibition checklist, printable labels and a vertical video. The basic edit is free, and you can preview the other styles.", "포트폴리오에 올려둔 작품을 골라 반입 목록과 인쇄용 캡션을 만들어요. 같은 작품으로 세로 영상도 만들 수 있어요. 기본 편집은 무료이고, 다른 편집도 미리 볼 수 있어요.")}</p>
          <Link className="text-link" href="/dashboard/exhibitions">{tx(locale, "Prepare an exhibition", "전시 준비하기")} <ArrowUpRight size={16} /></Link>
        </div>
      </section>
      <section className="uau-editorial-row">
        <h2>{tx(locale, "Talk through your work", "작품을 두고 이야기하는 자리")}</h2>
        <div>
          <p>{tx(locale, "Paid artist members can ask for gallery feedback once every six months, with a written option. Guest Open Tables are separate: when a date is announced, artists can apply without a fee by telling us what they are working on and what they want to ask.", "유료 작가 회원은 6개월에 한 번, 작업을 보여주고 갤러리의 의견을 들을 수 있어요. 직접 오기 어렵다면 글로 받을 수 있어요. 초청 오픈테이블은 별도로 열어요. 일정이 잡히면 작업 이야기와 질문을 적어 무료로 신청할 수 있어요.")}</p>
          <Link className="text-link" href="/open-table">{tx(locale, "Guest Open Table", "초청 오픈테이블 안내")} <ArrowUpRight size={16} /></Link>
        </div>
      </section>
      <ConnectionExample locale={locale} />
    </main>
  );
}
