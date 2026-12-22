import Link from "next/link";
import { signupHref } from "../login/login-destination";
import type { Metadata } from "next";
import { ArrowUpRight, Check, X } from "lucide-react";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";
import { formatDaily, foundingSeats, membershipPlans } from "../membership-plan";
import "./recruit.css";

export const metadata: Metadata = {
  title: "Join the first U.A.U artists",
  description: "U.A.U is an artist crew that began in a gallery. Your portfolio and crew verification are free, and three works are enough to start.",
  alternates: { canonical: "/recruit" },
};

const member = membershipPlans.find((plan) => plan.id === "member")!;
const founding = membershipPlans.find((plan) => plan.id === "founding")!;
// Rental spend at which a 10% member discount pays back the yearly pass.
const payback = (yearly: number) => (yearly * 10).toLocaleString("en-US");
const won = (amount: number) => amount.toLocaleString("en-US");

export default function RecruitPage() {
  const locale = getServerLocale();
  const steps = [
    [tx(locale, "Your details", "기본 정보"), tx(locale, "Name, practice, city and country, and a short bio of at least 40 characters.", "이름, 분야, 활동 도시와 국가, 40자 이상의 소개를 적습니다.")],
    [tx(locale, "Three works", "대표작 3점"), tx(locale, "Upload three works, each with a title and an image.", "제목과 이미지가 있는 작품 세 점을 올립니다.")],
    [tx(locale, "Open inquiries", "문의 받기 켜기"), tx(locale, "Let people reach you about buying, lending, exhibitions or collaboration.", "작품 구매·대여, 전시, 협업 문의를 받을 수 있게 합니다.")],
    [tx(locale, "UNFRAME review", "UNFRAME 검토"), tx(locale, "Once your details and three works are in, UNFRAME looks at your practice.", "정보와 대표작이 채워지면 UNFRAME이 작업을 살펴봅니다.")],
  ] as const;

  return <main><div className="page-wrap recruit-page">
    <section className="recruit-hero">
      <div>
        <p className="recruit-kicker">{tx(locale, "U.A.U · First artists", "U.A.U · 첫 작가 모집")}</p>
        <h1>{tx(locale, <>An artist crew<br />that began in a gallery</>, <>갤러리에서 시작한<br />아티스트 크루</>)}</h1>
        <p className="recruit-lead">{tx(locale, "Your works and record behind one link. No more rebuilding a portfolio PDF for every application.", "작품과 이력을 링크 하나로. 지원할 때마다 포트폴리오 PDF를 새로 만들지 않아도 됩니다.")}</p>
        <ul className="recruit-facts">
          <li><strong>₩0</strong>{tx(locale, "Portfolio and crew verification", "포트폴리오와 크루 인증")}</li>
          <li><strong>3</strong>{tx(locale, "Three works to start", "대표작 세 점이면 시작")}</li>
          <li><strong>{formatDaily(founding.yearly, locale)}</strong>{tx(locale, "A day, founding membership", "하루, 창립 멤버십")}</li>
        </ul>
        <div className="recruit-actions">
          <Link className="button button-join" href={signupHref("artist", "portfolio")}>{tx(locale, "Start for free", "무료로 시작하기")} <ArrowUpRight size={16} /></Link>
          <Link className="underlined-link" href="/portfolio-example">{tx(locale, "See a sample portfolio", "포트폴리오 예시 보기")}</Link>
        </div>
      </div>
      <figure className="recruit-mock" aria-label={tx(locale, "Fictional portfolio example", "가상 포트폴리오 예시")}>
        <span className="recruit-tag">{tx(locale, "Fictional example", "가상 예시")}</span>
        <img src="/assets/portfolio-example/study-1.jpg" alt="" />
        <figcaption><strong>{tx(locale, "Artist A", "작가 A")}</strong><span>{tx(locale, "Surface Notes · Group exhibition", "《표면의 기록》 · 단체전")}</span><code>uau.unframe.kr/artist/artist-a</code></figcaption>
      </figure>
    </section>

    <section className="recruit-three" aria-labelledby="recruit-three-title">
      <h2 id="recruit-three-title">{tx(locale, "Three separate things", "u.a.u.에서 할 수 있는 세 가지")}</h2>
      <div>
        <article><p className="recruit-k">{tx(locale, "Portfolio · free", "포트폴리오 · 무료")}</p><h3>{tx(locale, "An address for your work", "내 작업을 보여 줄 주소")}</h3><p>{tx(locale, "Works, bio, exhibitions and an international A4 CV, shared with one link.", "작품, 소개, 전시 이력, 국제 양식 A4 CV를 링크 하나로 공유합니다.")}</p></article>
        <article><p className="recruit-k">{tx(locale, "Crew verification · free", "크루 인증 · 무료")}</p><h3>{tx(locale, "Reviewed by UNFRAME", "UNFRAME이 승인하는 작가")}</h3><p>{tx(locale, "UNFRAME reviews your practice. Verification can never be bought, and approved artists get a U.A.U artist number.", "UNFRAME이 작업을 보고 검토합니다. 인증은 돈으로 살 수 없고, 승인되면 U.A.U 작가 번호가 붙습니다.")}</p></article>
        <article><p className="recruit-k">{tx(locale, "Membership · optional", "멤버십 · 선택")}</p><h3>{tx(locale, "For verified artists who want more", "인증 작가 중 원하는 분만")}</h3><p>{tx(locale, "A one-year pass with no auto-renewal. It never affects review.", "자동 결제 없는 1년권입니다. 심사와 인증에는 영향을 주지 않습니다.")}</p></article>
      </div>
      <p className="recruit-motto">{tx(locale, "A gallery that stays connected.", "전시에서 시작된 관계가 그 이후에도 이어집니다.")}</p>
    </section>

    <section className="recruit-steps" aria-labelledby="recruit-steps-title">
      <h2 id="recruit-steps-title">{tx(locale, "Three works are enough to begin", "대표작 세 점이면 시작할 수 있습니다")}</h2>
      <ol>{steps.map(([title, body]) => <li key={title}><strong>{title}</strong><span>{body}</span></li>)}</ol>
    </section>

    <section className="recruit-note" id="artist-note" aria-labelledby="recruit-note-title">
      <p className="recruit-k">{tx(locale, "UNFRAME AI artist-note assistant", "UNFRAME AI 작가노트 조수")} <span className="recruit-soon">{tx(locale, "Coming soon", "준비 중")}</span></p>
      <h2 id="recruit-note-title">{tx(locale, <>You write the sentences.<br />The AI asks and points.</>, <>문장은 작가가 쓰고,<br />AI는 묻고 짚어 줍니다</>)}</h2>
      <p className="recruit-lead">{tx(locale, "The U.A.U assistant never writes your artist note for you. It asks about your work and marks what to revisit in your own draft, so the finished note stays entirely in your voice.", "u.a.u.의 AI는 작가노트를 대신 써 주지 않습니다. 작품을 보고 질문을 던지고, 작가가 쓴 초안에서 고칠 곳을 짚어 줄 뿐입니다. 그래서 완성된 글은 100% 작가의 문체로 남습니다.")}</p>
      <div className="recruit-note-grid">
        <article><h3>{tx(locale, "Questions from your work", "질문으로 꺼내기")}</h3><p>{tx(locale, "It looks at your images and asks things like \"Was this bleed intended?\" You answer in your own words.", "작품 이미지를 보고 \"이 번짐은 의도한 건가요?\" 같은 질문을 던지면, 작가가 자기 말로 답합니다.")}</p></article>
        <article><h3>{tx(locale, "Notes on your draft", "초안 짚어 주기")}</h3><p>{tx(locale, "It marks vague sentences, repetition and big claims without support. You rewrite them yourself.", "모호한 문장, 같은 말의 반복, 근거 없이 큰 말을 표시해 줍니다. 고친 문장은 작가가 직접 씁니다.")}</p></article>
        <article><h3>{tx(locale, "Your material, sorted", "재료 정리")}</h3><p>{tx(locale, "Your answers are grouped by theme, material and process. Turning them into prose is yours.", "답한 내용을 주제, 재료, 과정으로 묶어 보여 줍니다. 그 재료로 글을 짓는 것은 작가의 몫입니다.")}</p></article>
      </div>
      <div className="recruit-chat" aria-label={tx(locale, "Fictional example", "가상 예시")}>
        <span className="recruit-tag">{tx(locale, "Fictional example", "가상 예시")}</span>
        <p><b>AI</b>{tx(locale, "Was the bleed at the edge of the canvas planned, or did it happen while you worked?", "화면 가장자리의 번짐은 처음부터 계획한 건가요, 작업 중에 생긴 건가요?")}</p>
        <p><b>{tx(locale, "Draft", "초안")}</b>{tx(locale, <>Your draft says <mark>it explores the origin of life</mark>. Which part of which work made you feel that? Try saying it in your own words.</>, <><mark>삶의 근원을 탐구한다</mark>는 문장이 있어요. 어떤 작품의 어떤 부분에서 그렇게 느끼셨는지 작가님의 말로 적어 보면 어떨까요?</>)}</p>
      </div>
      <ul className="recruit-nots">
        <li><X size={15} aria-hidden="true" />{tx(locale, "Never writes the finished note for you", "완성된 작가노트를 대신 쓰지 않습니다")}</li>
        <li><X size={15} aria-hidden="true" />{tx(locale, "Never imitates another artist's writing", "다른 작가의 글을 흉내 내게 하지 않습니다")}</li>
        <li><X size={15} aria-hidden="true" />{tx(locale, "Never invents your CV or awards", "이력, 수상처럼 확인이 필요한 사실은 지어내지 않습니다")}</li>
      </ul>
      <p className="recruit-motto">{tx(locale, "Not an artist note written by AI, but one you shaped in conversation with it.", "AI가 쓴 작가노트가 아니라, AI와 대화하며 정리한 작가노트입니다.")}</p>
      <p className="recruit-small">{tx(locale, "Launch timing and usage are announced separately.", "출시 시기와 이용 범위는 별도로 안내합니다.")}</p>
    </section>

    <section className="recruit-price" aria-labelledby="recruit-price-title">
      <h2 id="recruit-price-title">{tx(locale, "Start at ₩0. Membership only when you want it.", "시작은 0원, 멤버십은 원할 때만")}</h2>
      <div className="recruit-plans">
        <article><h3>{tx(locale, "Verified artist", "인증 작가")}</h3><p className="recruit-big">₩0</p><p className="recruit-small">{tx(locale, "No limit on numbers", "인원 제한 없음")}</p></article>
        <article className="is-member"><h3>{tx(locale, "Member", "멤버 1년권")}</h3><p className="recruit-big">{tx(locale, `${formatDaily(member.yearly, locale)} a day`, `하루 ${formatDaily(member.yearly, locale)}`)}</p><p className="recruit-small">{tx(locale, `₩${won(member.yearly)} a year`, `1년 ${won(member.yearly)}원`)}</p></article>
        <article className="is-founding"><p className="recruit-flag">{tx(locale, `First ${foundingSeats} only · never reopens`, `선착순 ${foundingSeats}명 · 다시 열리지 않음`)}</p><h3>{tx(locale, "Founding member", "창립 멤버 1년권")}</h3><p className="recruit-big">{tx(locale, `${formatDaily(founding.yearly, locale)} a day`, `하루 ${formatDaily(founding.yearly, locale)}`)}</p><p className="recruit-small">{tx(locale, `₩${won(founding.yearly)} a year · ₩${won(member.yearly - founding.yearly)} less than members`, `1년 ${won(founding.yearly)}원 · 멤버 1년권보다 ${won(member.yearly - founding.yearly)}원 적게`)}</p></article>
      </div>
      <div className="recruit-payback">
        <article><p className="recruit-k">{tx(locale, "Rental 10% off · members only", "대관 10% 할인 · 멤버 전용")} <span className="recruit-soon">{tx(locale, "New", "새로 더해짐")}</span></p>
          <h3>{tx(locale, `Rent ₩${payback(member.yearly)} and the pass pays for itself`, `대관 ${payback(member.yearly)}원이면 1년권 값이 돌아옵니다`)}</h3>
          <p>{tx(locale, `Members pay 10% less to rent UNFRAME. At ₩${payback(member.yearly)} of rental the discount alone equals the yearly pass, and from ₩${payback(founding.yearly)} for founding members.`, `UNFRAME을 대관할 때 대관료의 10%를 덜 냅니다. ${payback(member.yearly)}원어치를 대관하면 할인만으로 멤버 1년권 값 전부이고, 창립 멤버라면 ${payback(founding.yearly)}원부터 본전입니다.`)}</p></article>
        <article><p className="recruit-k">{tx(locale, "U.A.U members' show · members only", "U.A.U 회원전 · 멤버 전용")} <span className="recruit-soon">{tx(locale, "New", "새로 더해짐")}</span></p>
          <h3>{tx(locale, "After the portfolio comes the gallery wall", "포트폴리오 다음은 갤러리 벽입니다")}</h3>
          <p>{tx(locale, "UNFRAME opens a U.A.U members' show in weeks when its second room is free. Only members can take part, a chance to add a real gallery exhibition to your CV.", "UNFRAME 2관이 비는 주간에 U.A.U 회원전을 엽니다. 참여 자격은 멤버에게만 열려, 이력서에 실제 갤러리 전시 한 줄을 더할 기회가 됩니다.")}</p></article>
      </div>
      <p className="recruit-small">{tx(locale, "These two benefits are new and differ from the seal and spotlight that work today. Rental rates, show dates and conditions are announced separately.", "두 혜택은 새로 더해지는 것으로, 지금 켜지는 크레스트·스포트라이트와 다릅니다. 대관 요금, 회원전 일정과 참여 조건은 별도로 안내합니다.")}</p>
      <p className="recruit-free"><Check size={15} aria-hidden="true" />{tx(locale, "Members and non-members get the same review, the same listing order and the same growth rewards.", "멤버가 아니어도 심사와 인증, 작가 목록 순서, 활동으로 열리는 성장 보상은 똑같습니다.")}</p>
      <Link className="underlined-link" href="/membership">{tx(locale, "Compare every membership benefit", "멤버십 혜택 전체 비교")}</Link>
    </section>

    <section className="recruit-cta" aria-labelledby="recruit-cta-title">
      <h2 id="recruit-cta-title">{tx(locale, "Build your portfolio on U.A.U, free", "포트폴리오는 u.a.u.에서 무료로 만듭니다")}</h2>
      <p>{tx(locale, "Creating an account and building your page are free, and we never ask for payment details to start.", "계정 만들기와 포트폴리오 작성은 무료이며, 시작할 때 결제 정보를 묻지 않습니다.")}</p>
      <div className="recruit-actions">
        <Link className="button recruit-cta-main" href={signupHref("artist", "portfolio")}>{tx(locale, "Start for free", "무료로 시작하기")} <ArrowUpRight size={16} /></Link>
        <Link className="underlined-link" href="/join">{tx(locale, "How taking part works", "참여 안내 전체 보기")}</Link>
      </div>
    </section>
  </div></main>;
}
