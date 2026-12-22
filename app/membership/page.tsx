import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight, Check, Minus } from "lucide-react";
import { UauSeal } from "../components/uau-seal";
import { getServerLocale } from "../server-locale";
import { tx, type Locale } from "../i18n-shared";
import { benefitRows, dailyIncludes, formatDaily, formatWon, foundingSeats, imwebMembershipUrl, membershipPlans, monthlyWon, type BenefitRow, type DailyItem, type Plan, type PlanId } from "../membership-plan";
import { SealPreview } from "./seal-preview";
import "./membership.css";

export const metadata: Metadata = {
  title: "Membership",
  description: "U.A.U artist membership from about ₩134 a day: a one-year pass at ₩49,000 for the first 50 founding members or ₩69,000 for members. Gallery feedback once every six months, a seal and a turn in Member Spotlight.",
  alternates: { canonical: "/membership" },
};

function BuyAction({ locale }: { locale: Locale }) {
  return imwebMembershipUrl
    ? <a className="button button-blue" href={imwebMembershipUrl} target="_blank" rel="noreferrer">{tx(locale, "Buy the one-year pass", "1년권 결제하기")} <ArrowUpRight size={15} /></a>
    : <span className="membership-soon">{tx(locale, "The payment page opens soon.", "결제 페이지를 준비하고 있습니다.")}</span>;
}

function Cell({ value, locale }: { value: BenefitRow["cells"][PlanId]; locale: Locale }) {
  if (value === true) return <Check size={16} aria-label={tx(locale, "Included", "포함")} />;
  if (value === false) return <Minus size={14} className="is-none" aria-label={tx(locale, "Not included", "없음")} />;
  return <span>{tx(locale, value.en, value.ko)}</span>;
}

const member = membershipPlans.find((plan) => plan.id === "member")!;
const founding = membershipPlans.find((plan) => plan.id === "founding")!;
const won = (amount: number) => amount.toLocaleString("en-US");
// What every approved artist already gets for free, shown in the free card.
const freeItems: DailyItem[] = benefitRows.filter((row) => row.ready && row.cells.verified === true).map(({ en, ko, ready }) => ({ en, ko, ready }));

// The daily price, large, with the yearly price it comes from set small beneath.
function DailyPrice({ plan, locale }: { plan: Plan; locale: Locale }) {
  if (!plan.yearly) return <p className="membership-daily"><span className="membership-daily-label">{tx(locale, "Always", "언제나")}</span><strong>{formatWon(0, locale)}</strong><small>{tx(locale, "No payment", "결제 없음")}</small></p>;
  return <p className="membership-daily">
    <span className="membership-daily-label">{tx(locale, "A day, about", "하루")}</span>
    <strong>{formatDaily(plan.yearly, locale)}</strong>
    <small>{tx(locale, `${formatWon(plan.yearly, locale)} for one year`, `1년 ${plan.yearly.toLocaleString("en-US")}원`)}</small>
  </p>;
}

function IncludedList({ items, locale, lead }: { items: DailyItem[]; locale: Locale; lead?: string }) {
  const ready = items.filter((item) => item.ready);
  const coming = items.filter((item) => !item.ready);
  return <div className="membership-included">
    {lead && <p className="membership-included-lead">{lead}</p>}
    <ul>{ready.map((item) => <li key={item.en}><Check size={15} aria-hidden="true" />{tx(locale, item.en, item.ko)}</li>)}</ul>
    {coming.length > 0 && <>
      <p className="membership-included-soon">{tx(locale, "Coming soon · no extra cost when they open", "곧 추가 · 열리면 추가 비용 없이")}</p>
      <ul className="is-coming">{coming.map((item) => <li key={item.en}><em>{tx(locale, "Soon", "곧 추가")}</em>{tx(locale, item.en, item.ko)}</li>)}</ul>
    </>}
  </div>;
}

export default function MembershipPage() {
  const locale = getServerLocale();
  const faq = [
    [tx(locale, "Will I be charged again automatically?", "자동으로 다시 결제되나요?"), tx(locale, "No. It is a one-year pass. When the year ends the seal switches off by itself, and you decide whether to buy another year.", "아니요. 1년권이라 자동 결제가 없습니다. 1년이 지나면 크레스트가 저절로 꺼지고, 다음 해를 이어 갈지는 직접 정하시면 됩니다.")],
    [tx(locale, "When does my seal appear?", "크레스트는 언제 켜지나요?"), tx(locale, "After the UNFRAME team confirms the payment, within 12 hours. Write the email you use on U.A.U in the order form so we can find your page.", "UNFRAME 팀이 결제를 확인한 뒤, 12시간 이내에 켜집니다. 페이지를 찾을 수 있도록 주문서에 U.A.U 가입 이메일을 꼭 적어 주세요.")],
    [tx(locale, `What makes the founding ${foundingSeats} different?`, `창립 ${foundingSeats}인은 무엇이 다른가요?`), tx(locale, `They pay ${formatWon(founding.yearly, locale)} a year instead of ${formatWon(member.yearly, locale)}, wear the ink seal, and keep both for as long as they renew without a break. After ${foundingSeats} passes, founding closes for good.`, `연 ${won(member.yearly)}원 대신 ${won(founding.yearly)}원을 내고, 먹색 크레스트를 답니다. 끊기지 않고 갱신하는 동안 가격과 크레스트가 그대로 유지됩니다. ${foundingSeats}명이 차면 창립 멤버는 다시 열리지 않습니다.`)],
    [tx(locale, "Is this the same as my founding artist number?", "작가 번호의 '창립 작가'와 같은 건가요?"), tx(locale, "No. The founding number is free and given to the first approved artists. The ink seal belongs only to paid founding members.", "다릅니다. 작가 번호의 창립 표시는 먼저 승인된 작가에게 무료로 붙는 기록입니다. 먹색 크레스트는 유료 창립 멤버에게만 붙습니다.")],
    [tx(locale, "How is the daily price worked out?", "하루 가격은 어떻게 계산했나요?"), tx(locale, `The yearly price divided by 365 days and rounded. You pay once for the year: ${formatWon(member.yearly, locale)}, or ${formatWon(founding.yearly, locale)} for founding members. Nothing is charged daily.`, `1년 가격을 365일로 나눠 반올림한 값입니다. 결제는 1년에 한 번, ${won(member.yearly)}원(창립 멤버 ${won(founding.yearly)}원)입니다. 매일 결제되는 것은 없습니다.`)],
    [tx(locale, "Is there a monthly plan?", "월 결제는 없나요?"), tx(locale, `A monthly plan at ${formatWon(monthlyWon, locale)} is being prepared and will be announced here when it opens. The one-year pass at ${formatWon(member.yearly, locale)} costs ${formatWon(monthlyWon * 12 - member.yearly, locale)} less than twelve monthly payments (${formatWon(monthlyWon * 12, locale)}).`, `월 ${won(monthlyWon)}원 정기결제를 준비하고 있습니다. 열리면 이 페이지에 안내합니다. 1년권 ${won(member.yearly)}원은 월 결제 12달(${won(monthlyWon * 12)}원)보다 ${won(monthlyWon * 12 - member.yearly)}원 적습니다.`)],
    [tx(locale, "Why is it this cheap?", "왜 이렇게 저렴한가요?"), tx(locale, "U.A.U has just begun, so we only charge for what is already built. When statistics and the PDF export open, the price for new members goes up. Members who renew without a break keep the price they joined at.", "U.A.U는 이제 막 시작했고, 지금 드릴 수 있는 만큼만 받습니다. 통계와 PDF 내보내기가 열리면 새로 가입하는 분의 가격은 오릅니다. 끊기지 않고 갱신하는 멤버는 가입할 때의 가격 그대로입니다.")],
    [tx(locale, "What about refunds?", "환불은 어떻게 하나요?"), tx(locale, "You get a full refund within 7 days if you have not used the benefits. After that we refund the unused months: the price divided by 12, times the months left. A month that has started counts as used.", "결제 후 7일 안에 혜택을 쓰지 않았다면 전액 환불합니다. 그 뒤에는 낸 금액을 12개월로 나눠 남은 개월 수만큼 환불하고, 이미 시작한 달은 쓴 것으로 계산합니다.")],
  ] as const;

  return <main><div className="page-wrap membership-page">
    <section className="membership-hero">
      <div className="membership-hero-copy">
        <h1>{tx(locale, <>Gallery feedback<br />for your work.</>, <>지금 작업에 대해,<br />갤러리에 물어보세요.</>)}</h1>
        <div className="membership-hero-prices">
          <div><span>{tx(locale, "Member", "멤버")}</span><strong>{tx(locale, `About ${formatDaily(member.yearly, locale)} a day`, `하루 ${formatDaily(member.yearly, locale)}`)}</strong><small>{tx(locale, `${formatWon(member.yearly, locale)} a year`, `1년 ${member.yearly.toLocaleString("en-US")}원`)}</small></div>
          <div className="is-founding"><span>{tx(locale, `Founding member · first ${foundingSeats}`, `창립 멤버 · 선착순 ${foundingSeats}명`)}</span><strong>{tx(locale, `About ${formatDaily(founding.yearly, locale)} a day`, `하루 ${formatDaily(founding.yearly, locale)}`)}</strong><small>{tx(locale, `${formatWon(founding.yearly, locale)} a year · ${formatWon(member.yearly - founding.yearly, locale)} less than members`, `1년 ${won(founding.yearly)}원 · 멤버보다 ${won(member.yearly - founding.yearly)}원 적게`)}</small></div>
        </div>
        <p>{tx(locale, "A one-year pass with no auto-renewal. When the year ends it simply stops, and you decide whether to go on.", "자동 결제 없는 1년권입니다. 1년이 지나면 저절로 끝나고, 이어 갈지는 직접 정하시면 됩니다.")}</p>
        <div className="membership-hero-actions"><BuyAction locale={locale} /><a className="underlined-link" href="#compare">{tx(locale, "Compare plans", "구성 비교")}</a></div>
      </div>
      <SealPreview locale={locale} />
    </section>

    <section className="membership-compare" aria-labelledby="feedback-title">
      <div className="membership-section-head"><h2 id="feedback-title">{tx(locale, "Gallery feedback, twice per annual pass", "6개월마다 받는 갤러리 피드백")}</h2><p>{tx(locale, "Send up to three works and one question. An active artist pass includes one request during each six-month period, at no Orb cost. You can ask for a written reply if you cannot come to Insadong.", "작품 세 점 이내와 질문 하나를 보내 주세요. 작가 1년권은 멤버십 시작일부터 6개월마다 한 번, 총 두 번 신청할 수 있어요. 오브는 쓰지 않아요. 인사동에 오기 어려우면 글로 답변을 받을 수 있어요.")}</p></div>
      <div className="membership-actions"><Link className="button button-blue" href="/dashboard/feedback">{tx(locale, "Request gallery feedback", "갤러리 피드백 신청")}</Link><Link className="underlined-link" href="/open-table">{tx(locale, "Guest Open Table schedule", "초청 오픈테이블 일정")}</Link></div>
      <p>{tx(locale, "Guest Open Tables happen on announced dates. Artists apply for free with a short story and a question. These sessions do not use your feedback allowance.", "초청 오픈테이블은 일정이 잡힐 때만 열어요. 작가 계정으로 짧은 사연과 질문을 보내 무료로 신청할 수 있어요. 정기 피드백 횟수는 그대로예요.")}</p>
    </section>

    <section className="membership-plans" aria-labelledby="plans-title">
      <div className="membership-section-head"><h2 id="plans-title">{tx(locale, "What a day pays for", "하루 값에 들어 있는 것")}</h2><p>{tx(locale, "Ticked items work today. Items marked soon are being built and switch on for members as they open.", "체크한 것은 지금 바로 쓰는 혜택입니다. '곧 추가'는 만들고 있는 기능으로, 열리는 대로 멤버에게 켜집니다.")}</p></div>
      <div className="membership-plan-row">{membershipPlans.map((plan) => <article className={`membership-plan is-${plan.id}`} key={plan.id}>
        <h3>{tx(locale, plan.label.en, plan.label.ko)}{plan.id !== "verified" && <UauSeal membership={{ tier: plan.id }} size={30} locale={locale} />}</h3>
        <DailyPrice plan={plan} locale={locale} />
        <p className="membership-plan-note">{tx(locale, plan.note.en, plan.note.ko)}</p>
        {plan.id === "verified"
          ? <IncludedList items={freeItems} locale={locale} />
          : <IncludedList items={dailyIncludes(plan.id)} locale={locale} lead={tx(locale, "Everything free, plus", "인증 작가 혜택 전부에 더해")} />}
      </article>)}</div>
    </section>

    <section className="membership-compare" id="compare" aria-labelledby="compare-title">
      <div className="membership-section-head"><h2 id="compare-title">{tx(locale, "What changes", "무엇이 달라지나요")}</h2><p>{tx(locale, "Rows marked soon are being built. They switch on for members as soon as they open, at no extra cost.", "'곧 추가' 표시는 만들고 있는 기능입니다. 열리는 대로 추가 비용 없이 멤버에게 켜집니다.")}</p></div>
      <div className="membership-table-wrap"><table className="membership-table">
        <thead><tr><th scope="col"><span className="sr-only">{tx(locale, "Benefit", "혜택")}</span></th>{membershipPlans.map((plan) => <th scope="col" key={plan.id} className={`is-${plan.id}`}>{tx(locale, plan.label.en, plan.label.ko)}<small>{plan.yearly ? tx(locale, `${formatDaily(plan.yearly, locale)} a day · ${formatWon(plan.yearly, locale)} a year`, `하루 ${formatDaily(plan.yearly, locale)} · 1년 ${plan.yearly.toLocaleString("en-US")}원`) : formatWon(0, locale)}</small></th>)}</tr></thead>
        <tbody>{benefitRows.map((row) => <tr key={row.en} className={row.ready ? undefined : "is-coming"}>
          <th scope="row">{tx(locale, row.en, row.ko)}{!row.ready && <em>{tx(locale, "soon", "곧 추가")}</em>}</th>
          {membershipPlans.map((plan) => <td key={plan.id} className={`is-${plan.id}`}><Cell value={row.cells[plan.id]} locale={locale} /></td>)}
        </tr>)}</tbody>
      </table></div>
    </section>

    <section className="membership-split" aria-labelledby="split-title">
      <h2 id="split-title">{tx(locale, "What money buys, and what it does not", "돈으로 사는 것과 살 수 없는 것")}</h2>
      <div className="membership-split-cols">
        <div><h3>{tx(locale, "Membership buys", "멤버십으로 사는 것")}</h3><p>{tx(locale, "Gallery feedback, the seal, the spotlight turn and member tools.", "갤러리 피드백, 크레스트, 스포트라이트 차례와 멤버 도구가 포함됩니다.")}</p></div>
        <div><h3>{tx(locale, "Activity earns", "활동으로만 얻는 것")}</h3><p>{tx(locale, "Growth rewards such as the audio docent and moving cover stay open to every artist who records their practice. They are never for sale.", "오디오 도슨트, 무빙 커버 같은 성장 보상은 활동을 기록하는 모든 작가에게 열려 있습니다. 돈으로 팔지 않습니다.")}</p></div>
        <div><h3>{tx(locale, "Nobody buys", "누구도 살 수 없는 것")}</h3><p>{tx(locale, "Review and approval. Every artist is verified the same way, member or not.", "심사와 승인입니다. 멤버든 아니든 모든 작가는 같은 기준으로 인증됩니다.")}</p></div>
      </div>
    </section>

    <section className="membership-how" aria-labelledby="how-title">
      <h2 id="how-title">{tx(locale, "How to join", "가입 방법")}</h2>
      <ol>
        <li><strong>{tx(locale, "Get verified", "인증 받기")}</strong>{tx(locale, "Apply as a U.A.U artist first. Verification is free.", "먼저 U.A.U 인증 작가로 승인을 받으세요. 인증은 무료입니다.")}</li>
        <li><strong>{tx(locale, "Buy the pass", "1년권 결제")}</strong>{tx(locale, "Buy the one-year pass in the UNFRAME shop and write your U.A.U email in the order form.", "UNFRAME 스토어에서 1년권을 결제하고, 주문서에 U.A.U 가입 이메일을 적어 주세요.")}</li>
        <li><strong>{tx(locale, "Seal on", "크레스트 켜짐")}</strong>{tx(locale, "The team confirms the payment and turns on your seal and spotlight. A year later they switch off by themselves.", "운영팀이 결제를 확인하고 크레스트와 스포트라이트를 켭니다. 1년 뒤에는 저절로 꺼집니다.")}</li>
      </ol>
      <div className="membership-actions"><BuyAction locale={locale} /><Link className="underlined-link" href="/join">{tx(locale, "Not verified yet? Join U.A.U", "아직 인증 전이라면 · U.A.U 참여 안내")}</Link></div>
    </section>

    <section className="membership-faq" aria-labelledby="faq-title">
      <h2 id="faq-title">{tx(locale, "Questions", "자주 묻는 질문")}</h2>
      <div>{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>
  </div></main>;
}
