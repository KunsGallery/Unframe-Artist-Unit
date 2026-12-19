"use client";

import type { User } from "firebase/auth";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { supportApi, supportError, readableDate } from "../../artist-support/client";
import { supportLimits, type FeedbackRecord, type ProfileAccess } from "../../artist-support/model";
import { DashboardSidebar } from "../dashboard-sidebar";

type FeedbackState = { access: ProfileAccess; requests: FeedbackRecord[] };
type T = (ko: string, en: string) => string;

export function FeedbackDesk() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active={"feedback" as Parameters<typeof DashboardSidebar>[0]["active"]} />
    <section className="dashboard-main support-layout">
      <div className="dashboard-top support-top"><div><h1>{t("갤러리 피드백", "Gallery feedback")}</h1><p>{t("작품 세 점 이내와 지금 궁금한 질문 하나를 보내 주세요. 유료 작가 멤버십은 시작일 기준 6개월마다 한 번 신청할 수 있어요. 오브는 쓰지 않아요.", "Send up to three works and one question. Paid artist members can ask once every six months from their pass start date, at no Orb cost.")}</p></div></div>
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user
        ? <FeedbackAccount key={user.uid} user={user} t={t} locale={locale} />
        : <Link className="button button-blue" href="/login?intent=artist-feedback">{t("로그인하기", "Sign in")}</Link>}
      <div className="support-block"><Link className="text-link" href="/open-table">{t("초청 오픈테이블은 따로 신청해요", "Guest Open Table applications are separate")}</Link></div>
    </section></div></main>;
}

function FeedbackAccount({ user, t, locale }: { user: User; t: T; locale: "ko" | "en" }) {
  const [data, setData] = useState<FeedbackState>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("written"), [works, setWorks] = useState(""), [question, setQuestion] = useState("");
  const load = useCallback(async () => {
    setError(undefined);
    try { setData(await supportApi<FeedbackState>("feedback", user)); }
    catch (err) { setError(err); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  const access = data?.access;
  const used = access?.state === "eligible" && data?.requests.some(item => item.term === access.term && item.slot === access.slot);
  return <>
    {error !== undefined && <p role="alert">{supportError(error, t)} <button className="button button-quiet" type="button" onClick={() => void load()}>{t("다시 확인", "Retry")}</button></p>}
    {!data && error === undefined && <p>{t("피드백 신청 내역을 불러오는 중…", "Loading feedback requests…")}</p>}
    {notice && <p role="status">{t("피드백을 신청했어요. 운영팀 답변은 이 화면에 나와요.", "Request received. The reply will appear here.")}</p>}
    {access && access.state !== "eligible" && <div className="support-block">
      <p>{access.state === "dates" ? t("멤버십 시작일과 종료일을 확인해야 해요. 언프레임 운영팀에 문의해 주세요.", "Ask UNFRAME to confirm the start and end dates on your pass.")
        : access.state === "inactive" ? t("사용할 수 있는 멤버십 기간이 아니에요.", "Your pass is not active.")
        : (access.state === "not_artist" ? t("작가 계정으로 신청할 수 있어요.", "Use an artist account to request feedback.") : t("유료 작가 멤버십으로 신청할 수 있어요.", "Feedback is included in the paid artist membership."))}</p>
      <Link className="text-link" href="/membership">{t("작가 멤버십 보기", "Artist membership")}</Link>
    </div>}
    {access?.state === "eligible" && <section className="support-block">
      <h2>{t("이번 신청 기간", "Current period")}</h2><p>{access.start} ~ {access.end} KST · {t(`1년권의 ${access.slot}번째 신청 기간`, `Period ${access.slot} of your pass`)}</p>
      {used ? <p>{t("이번 기간에는 이미 신청했어요. 답변은 아래에서 확인할 수 있어요.", "You have already requested feedback in this period. Look below for the reply.")} </p>
        : error === undefined && <form onSubmit={async event => {
          event.preventDefault(); if (busy) return;
          setBusy(true); setError(undefined); setNotice(false);
          try { await supportApi("feedback", user, { action: "feedback", works, question, mode }); setNotice(true); setWorks(""); setQuestion(""); await load(); }
          catch (err) { setError(err); }
          finally { setBusy(false); }
        }}>
          <label>{t("어떻게 받을까요?", "How would you like the feedback?")}<select value={mode} onChange={e => setMode(e.target.value)}>
            <option value="written">{t("글로 받기", "Written reply")}</option><option value="in_person">{t("인사동에서 만나기 (일정 확인 후)", "In person in Insadong, by arrangement")}</option>
          </select></label>
          <label>{t("함께 보고 싶은 작품 (제목이나 열 수 있는 링크, 3점 이내)", "Up to three work titles or links")}<textarea rows={3} maxLength={supportLimits.works} value={works} onChange={e => setWorks(e.target.value)} required /></label>
          <label>{t("지금 묻고 싶은 질문 하나", "One question you'd like to ask")}<textarea rows={4} maxLength={supportLimits.question} value={question} onChange={e => setQuestion(e.target.value)} required /></label>
          <p className="support-metadata">{t("신청 내용과 답변은 나와 담당 운영팀만 볼 수 있어요.", "Only you and the program team can see your request and reply.")}</p>
          <button className="button button-blue" type="submit" disabled={busy}>{busy ? t("보내는 중…", "Sending…") : t("피드백 신청", "Request feedback")}</button>
        </form>}
    </section>}
    {Boolean(data?.requests.length) && <section className="support-block">
      <h2>{t("내 신청과 답변", "My requests and replies")}</h2>
      {data?.requests.map(item => <article className="support-record" key={item.id}>
        <p className="support-metadata">{readableDate(item.createdAt, locale)} · {item.status === "answered" ? t("운영팀 답변", "Team reply") : t("접수", "Received")}</p>
        <h3>{item.question}</h3><p>{item.works}</p>
        {item.reply && <p className="support-answer">{item.reply}</p>}
      </article>)}
    </section>}
  </>;
}
