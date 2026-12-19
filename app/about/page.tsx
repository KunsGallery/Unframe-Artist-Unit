import Link from "next/link";
import { ArrowDown, ArrowUpRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import { ConnectionExample } from "../connections/connection-example";
import { getServerLocale } from "../server-locale";
import { foundingSeats, formatDaily, imwebMembershipUrl, membershipPlans } from "../membership-plan";
import { audiences } from "./audiences";
import { PringGuide } from "./pring-guide";
import "./guide.css";

export const metadata: Metadata = {
  title: "About | UNFRAME ART UNION",
  description: "작가·갤러리·컬렉터·아트러버를 위한 U.A.U 이용 안내. 무료 기능과 유료 멤버십, 언프레임 마스코트 프링이의 네 가지 역할을 소개합니다.",
  alternates: { canonical: "/about" },
};

export default function AboutPage({ searchParams }: { searchParams?: { for?: string | string[] } }) {
  // Fixed audience IDs only. A role link neither changes an account nor confers access.
  const selected = audiences.find(a => a.id === searchParams?.for);
  const locale = getServerLocale();
  const t = (ko: string, en: string) => locale === "ko" ? ko : en;
  const faq = [
    [t("작가 인증과 유료 멤버십은 같은 건가요?", "Is artist verification a paid benefit?"), t("아니요. 작가 인증과 크루 참여는 결제와 별개예요. 유료 크레스트는 멤버십 표시이지, 작품의 평가나 전시 선정 순위가 아니에요.", "No. Artist verification and crew participation are separate from payment. A paid crest identifies a membership, not an artistic rank or exhibition selection.")],
    [t("꼭 작품을 산 적이 있어야 컬렉터가 될 수 있나요?", "Must I already own art to join as a collector?"), t("아니요. 공개 자료는 누구나 볼 수 있고, 작품 저장·팔로우·문의를 계정에 남기고 싶을 때 무료로 시작하면 돼요.", "No. The public archive is open to everyone. Start a free account if you want to save, follow or ask about a work.")],
    [t("갤러리로 참여하면 내부 자료도 공개해야 하나요?", "Does a gallery have to share its business records?"), t("아니요. 갤러리 이름과 소개, 전시와 참여 작가처럼 공개할 내용을 직접 골라요. 작가 계약이나 수익 구조를 제출하는 절차가 아니에요.", "No. Choose the public-facing information you want to share: your gallery, exhibitions and participating artists. You are not asked to submit artist contracts or your revenue structure.")],
    [t("아트러버도 유료 멤버십을 선택할 수 있나요?", "Can art lovers choose a paid membership?"), t("네. 아트러버와 컬렉터는 같은 프렌즈 멤버십 대상이에요. 가입하지 않아도 공개 작품과 전시를 볼 수 있고, 프렌즈의 가격과 가입 일정은 확정되면 안내해요.", "Yes. Art lovers and collectors are both eligible for the Friends membership. Public works and exhibitions remain open without an account. We’ll announce pricing and sign-up dates once confirmed.")],
    [t("갤러리·기관 유료 멤버십은 지금 결제할 수 있나요?", "Can I pay for a gallery or institution membership now?"), t("이 페이지에서는 아직 신청이나 결제를 받지 않아요. 요금과 일정은 공개할 때 안내해요. 유료 결제와 무관하게 공개 작가·작품을 찾아볼 수 있어요.", "This page does not accept applications or payments yet. Pricing and sign-up dates will be announced separately. You can browse public artists and works without paying.")],
  ];
  return <main className="page-wrap about-guide">
    <header className="ag-hero" id="guide-top">
      {selected ? <div className="ag-first-step" aria-labelledby="first-step-heading">
        <p className="ag-kicker">{selected.label} / {t("첫걸음", "FIRST STEP")}</p>
        <h1 id="first-step-heading">{selected.first.headline[locale]}</h1>
        <p className="ag-intro">{selected.first.prompt[locale]}</p>
        <div className="ag-first-links">
          <span className="ag-access">{selected.first.access[locale]}</span>
          <Link className="ag-first-cta" href={selected.first.href}>{selected.first.action[locale]} <ArrowUpRight size={18} aria-hidden="true"/></Link>
          {selected.id === "artist" && <Link className="ag-link" href="/portfolio-example">{t("로그인 없이 예시 보기", "View a sample without signing in")} <ArrowUpRight size={15} aria-hidden="true"/></Link>}
          <a className="ag-link" href={`#${selected.id}`}>{t("이 역할의 무료·유료 안내", "Free and paid guide for this role")} <ArrowDown size={15} aria-hidden="true"/></a>
        </div>
      </div> : <div><p className="ag-kicker">ABOUT / UNFRAME ART UNION</p>
        <h1>{t("작품 한 점에서,", "One work,")}<br/>{t("다음 만남으로.", "many ways in.")}</h1>
        <p className="ag-intro">{t("어떤 작가는 전시 제안에 보낼 세 점을 고르고, 어떤 관람객은 어제 본 작품의 제목을 다시 찾아요. U.A.U는 인사동 전시 현장에서 시작해 작품과 사람, 그다음 이야기를 이어주는 곳이에요.", "An artist picks three pieces for an exhibition proposal. A visitor looks up a work they saw yesterday. U.A.U grew out of exhibitions in Insadong to help those encounters continue.")}</p>
        <a className="ag-link ag-meet-pring" href="#pring">{t("프링이 만나기", "Meet Pring")} <ArrowDown size={15} aria-hidden="true"/></a>
      </div>}
      <nav className="ag-index" aria-label={t("관심별 이용 안내", "Choose your guide")}><p className="ag-kicker">{t("어떻게 이용하고 싶으세요?", "WHAT BRINGS YOU HERE?")}</p>
        {audiences.map((a,i)=><Link key={a.id} prefetch={false} href={`/about?for=${a.id}#guide-top`} aria-current={selected?.id === a.id ? "page" : undefined}><span className="ag-number">0{i+1}</span><div><strong>{a.name[locale]}</strong><small>{a.task[locale]}</small></div><ArrowUpRight size={19} aria-hidden="true"/></Link>)}
      </nav>
    </header>
    <section className="ag-band" aria-labelledby="quick"><p className="ag-kicker">01 / QUICK GUIDE</p><h2 id="quick">{t("무료로 어디까지 가능할까요?", "What can I do for free?")}</h2>
      <div className="ag-comparison"><div className="ag-table-head" aria-hidden="true"><span>{t("누가", "Audience")}</span><span>{t("무료로 하는 일", "Without paying")}</span><span>{t("유료 이용", "Paid options")}</span></div>
        {audiences.map(a=><div className="ag-table-row" key={a.id}><a href={`#${a.id}`}>{a.name[locale]} <ArrowDown size={13} aria-hidden="true"/></a><p><b>{t("무료", "Free")}</b>{a.free[locale]}</p><p><b>{t("유료", "Paid")}</b>{a.paid[locale]}</p></div>)}
      </div><p className="ag-comparison-note">{t("둘러보기는 누구나 무료예요. 유료 멤버십의 안내 가격, 검토안과 실제 이용 여부를 구분해 적었어요.", "Browsing is free for everyone. Listed prices, proposals and current availability are shown separately.")}</p><a className="ag-link" href="#artist-membership">{t("작가 멤버십의 가격과 판매 상태", "Artist pass: prices and availability")} <ArrowDown size={15}/></a>
    </section>
    <PringGuide locale={locale} />
    <div className="ag-band ag-use"><p className="ag-kicker">03 / FIELD NOTES</p><h2>{t("내게 맞는 이용법", "Your guide in practice")}</h2>
      {audiences.map((a,i)=><section className="ag-audience" key={a.id} id={a.id} aria-labelledby={`${a.id}-title`}>
        <div className="ag-side"><p className="ag-folio">0{i+1}</p><h3 id={`${a.id}-title`}>{a.name[locale]}</h3><span className="ag-kicker">{a.label}</span></div>
        <div className="ag-copy"><h4>{a.headline[locale]}</h4><p>{a.story[locale]}</p><ul>{a.actions.map(line=><li key={line.en}>{line[locale]}</li>)}</ul>
          {a.paidPlan && <aside className="ag-note ag-paid"><strong>{t("선택형 유료 멤버십", "Optional paid membership")}</strong><h5>{a.paidPlan.price[locale]}</h5><p>{a.paidPlan.benefits[locale]}</p><p className="ag-paid-status">{a.paidPlan.status[locale]}</p></aside>}
          <aside className="ag-note"><strong>{t("이렇게 써보세요", "Try this")}</strong><p>{a.example[locale]}</p></aside>
          <div className="ag-links">{a.links.map(link=><Link className="ag-link" href={link.href} key={link.href}>{link.label[locale]} <ArrowUpRight size={15} aria-hidden="true"/></Link>)}</div>
        </div></section>)}
    </div>
    <section className="ag-band ag-members" id="artist-membership" aria-labelledby="membership-heading"><p className="ag-kicker">04 / ARTIST MEMBERSHIP</p>
      <h2 id="membership-heading">{t("작가 멤버십을 선택한다면", "If an artist pass makes sense for you")}</h2>
      <p className="ag-lead">{t("기본 포트폴리오와 문의는 무료예요. 유료 1년권은 여기에 이름 옆 크레스트, 홈 멤버 스포트라이트 순환 소개, CV 글꼴 5종과 하단 표기 선택을 더해요.", "A basic portfolio and inquiries are free. The one-year artist pass adds a crest by your name, a turn in the home Member Spotlight, and five typefaces and an optional footer for your CV.")}</p>
      <div className="ag-prices">{membershipPlans.filter(p=>p.yearly>0).map(p=><section key={p.id}><h3>{p.label[locale]}</h3><p><strong>{p.yearly.toLocaleString("en-US")}</strong> {t("원 / 1년", "KRW / year")}</p><small>{t(`하루로 환산하면 ${formatDaily(p.yearly, locale)}`, `Around ${formatDaily(p.yearly, locale)} per day`)}</small><div>{p.id==="founding"?t(`선착순 ${foundingSeats}명 한정 · 먹색 크레스트`,`Limited to the first ${foundingSeats} · Ink crest`):t("일반 연간 멤버 · 블루 크레스트","Annual member · Blue crest")}</div></section>)}</div>
      <p>{t("두 상품 모두 자동 갱신되지 않아요. 하루 환산액은 비교를 위한 수치이고 실제 금액은 1년권 기준이에요.", "Neither pass renews automatically. Daily equivalents are for comparison; the prices above cover one year.")}</p>
      <p className="ag-sale"><strong>{t("판매 상태", "Availability")}</strong> {imwebMembershipUrl?t("판매 페이지가 연결되어 있어요. 현재 판매 여부와 조건은 멤버십 안내에서 확인해 주세요.", "A checkout destination is connected. Check the membership page for current availability and terms."):t("결제 페이지를 준비하고 있어 지금은 이곳에서 구매할 수 없어요.", "Checkout is not open. You cannot buy a pass here right now.")}</p>
      <Link href="/membership" className="ag-link">{t("멤버십 상세 안내와 판매 상태", "Membership details and availability")} <ArrowUpRight size={15}/></Link>
    </section>
    <section className="ag-band ag-planning" id="on-the-table" aria-labelledby="planning-title"><p className="ag-kicker">{t("05 / 기획 중 · 아직 신청할 수 없어요", "05 / IN DEVELOPMENT · NOT OPEN FOR SIGN-UP")}</p>
      <h2 id="planning-title">{t("인사동에서, 작업을 함께 보는 시간", "A conversation about your work, in Insadong")}</h2>
      <p className="ag-lead">{t("Kün’s Gallery는 2022년 6월부터 인사동에서 작가와 함께 기획전을 만들어 왔어요. 전시가 끝나도 작가에게 남을 만한 피드백을 어떻게 건넬지, 다음 세 가지를 고민하고 있어요.", "Kün’s Gallery has worked with artists on curated shows in Insadong since June 2022. We’re exploring three ways that experience could benefit artists beyond a single exhibition.")}</p>
      <dl className="ag-notes"><div><dt>{t("오픈 테이블", "Open Table")}</dt><dd>{t("작품 세 점과 질문 하나를 가져와, 갤러리 디렉터와 다른 작가들이 같은 테이블에서 함께 보고 이야기를 나누는 소규모 모임을 구상하고 있어요.", "A proposed small meeting where an artist brings three pieces and one question to discuss around a table with a gallery director and fellow artists.")}</dd></div>
      <div><dt>{t("연 1회 디렉터 리뷰", "Annual director review")}</dt><dd>{t("유료 작가 멤버가 추첨 없이 연 1회 작업을 검토받고, 방문이 어렵거나 공개 발표를 원치 않으면 비공개 서면 피드백을 선택하는 방식을 검토하고 있어요.", "We’re considering one review per year for artist members without a lottery, with a private written option if visiting or sharing work with a group isn’t right for you.")}</dd></div>
      <div><dt>Orb · {t("작업 제작 포인트", "Making credits")}</dt><dd>{t("멤버십과 별도로 제작에 쓰는 단위예요. 가입 시 100 Orb를 지급하고, 내 작품 자료로 전시 캐러셀·스토리 이미지·맞춤 포트폴리오를 의뢰할 때 쓰는 방안을 검토하고 있어요. 앞서 소개한 기본 포트폴리오 PDF는 무료예요.", "Orb is a proposed production credit, separate from the membership itself. We’re exploring a 100 Orb joining grant and using credits for exhibition carousels, story images and custom portfolios made from an artist’s archive. The basic portfolio PDF described above is free.")}</dd></div></dl>
      <small>{t("위 세 가지는 아직 확정되거나 제공되는 혜택이 아니에요. 일정·정원·지급 조건은 정해지면 별도로 안내해요. 멤버십이나 프로그램 참여가 전시 선정으로 이어지는 것은 아니에요.", "These proposals are not currently included benefits. Dates, capacity and eligibility will be announced only if confirmed. Neither membership nor programme participation guarantees an exhibition.")}</small>
    </section>
    <section className="ag-band ag-record" aria-labelledby="field-title"><p className="ag-kicker">06 / FROM THE GALLERY</p><h2 id="field-title">{t("전시장에서 실제로 남긴 기록", "From an actual exhibition")}</h2><h3>All I Want For Christmas Is Art</h3><p>{t("2026년 12월, 인사동 UNFRAME에서 일곱 작가의 소품이 한자리에 모였어요. 전시에서 만난 작품을 글로 다시 읽는 경험이 궁금하다면, U#의 실제 기록부터 펼쳐보세요. 유료 가입에 따라 전시나 기사 게재가 약속되는 것은 아니에요.", "In December 2026, UNFRAME brought together small works by seven artists in Insadong. Read the U# editorial to revisit the exhibition through words. A paid pass does not promise a show or press coverage.")}</p>
      <a className="ag-link" href="https://magazine.unframe.kr/article/026">{t("U# 026 읽기", "Read U# 026")} <ArrowUpRight size={15}/></a>
    </section>
    <ConnectionExample locale={locale}/>
    <section className="ag-band ag-faq"><p className="ag-kicker">FAQ</p><h2>{t("자주 묻는 질문", "A few common questions")}</h2>{faq.map(([q,a])=><details key={q}><summary>{q}<Plus size={18} aria-hidden="true"/></summary><p>{a}</p></details>)}<a className="ag-link" href="#guide-top">{t("이용 안내 처음으로", "Back to the guides")} ↑</a></section>
  </main>;
}
