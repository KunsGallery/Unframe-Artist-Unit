"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, Check } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx, type Locale } from "../i18n-shared";
import { saveUnframeCall, useUnframeCalls } from "./client";
import { callDay, callHref, callState, daysLeft, joinCallsUrl, sortCalls, type CallState, type UnframeCall } from "./model";
import "./unframe-calls.css";

const pastShown = 3;

const stateLabel = (locale: Locale, state: CallState) => ({ open: tx(locale, "Open", "모집 중"), soon: tx(locale, "Upcoming", "모집 예정"), closed: tx(locale, "Closed", "마감") })[state];

function day(locale: Locale, iso: string) {
  return iso ? new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en", { month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Seoul" }).format(new Date(iso)) : "";
}

function Countdown({ locale, call, state, now }: { locale: Locale; call: UnframeCall; state: CallState; now: Date }) {
  const left = daysLeft(state === "soon" ? call.opensAt : call.closesAt, now);
  if (left === null || state === "closed") return null;
  const label = state === "soon"
    ? left > 0 ? tx(locale, `Opens in ${left} days`, `${left}일 뒤 시작`) : tx(locale, "Opens today", "오늘 시작")
    : left > 0 ? `D-${left}` : tx(locale, "Closes today", "오늘 마감");
  return <strong className="uc-left" data-urgent={state === "open" && left <= 3}>{label}</strong>;
}

function CallCard({ locale, call, calls, now }: { locale: Locale; call: UnframeCall; calls: UnframeCall[]; now: Date }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "error">("");
  const state = callState(call, now);
  const dates = [[tx(locale, "Opens", "접수 시작"), call.opensAt], [tx(locale, "Closes", "접수 마감"), call.closesAt], [tx(locale, "Results", "결과 발표"), call.announcesAt]].filter(([, value]) => value);

  async function save() {
    if (!user || saved === "saving") return;
    setSaved("saving");
    try { await saveUnframeCall(user.uid, call); setSaved("saved"); } catch { setSaved("error"); }
  }

  return <article className="uc-card">
    {call.posterUrl && <img className="uc-poster" src={call.posterUrl} alt={tx(locale, `Poster: ${call.title}`, `${call.title} 포스터`)} loading="lazy" />}
    <div className="uc-body">
      <p className="uc-top"><span className="uc-state" data-state={state}>{stateLabel(locale, state)}</span><Countdown locale={locale} call={call} state={state} now={now} /></p>
      <h3>{call.title}</h3>
      {(call.subtitle || call.summary) && <p className="uc-summary">{call.subtitle || call.summary}</p>}
      {dates.length > 0 && <dl className="uc-dates">{dates.map(([label, value]) => <div key={label}><dt>{label}</dt><dd><time dateTime={value}>{day(locale, value)}</time></dd></div>)}</dl>}
      <div className="uc-actions">
        <a className="button button-blue" href={callHref(call, calls, now)} target="_blank" rel="noopener noreferrer">{state === "open" ? tx(locale, "Read and apply", "자세히 보고 지원하기") : tx(locale, "Read the call", "공고 보기")} <ArrowUpRight size={14} aria-hidden="true" /></a>
        {user && (saved === "saved"
          ? <Link className="text-link" href="/dashboard/calls"><Check size={14} aria-hidden="true" /> {tx(locale, "Saved. Open my list", "담았어요. 준비 목록 보기")}</Link>
          : <button type="button" className="uc-save" disabled={saved === "saving"} onClick={() => void save()}><Bookmark size={14} aria-hidden="true" /> {saved === "saving" ? tx(locale, "Saving…", "담는 중…") : tx(locale, "Add to my list", "준비 목록에 담기")}</button>)}
      </div>
      {saved === "error" && <p className="uc-error" role="alert">{tx(locale, "Couldn't save it. Try again in a moment.", "담지 못했어요. 잠시 뒤 다시 눌러 주세요.")}</p>}
    </div>
  </article>;
}

/** The open calls section on /radar. */
export function UnframeCalls() {
  const { locale } = useLanguage();
  const { state, calls, now } = useUnframeCalls();
  const joinLink = <a className="text-link" href={joinCallsUrl} target="_blank" rel="noopener noreferrer">{tx(locale, "Open the UNFRAME open call page", "UNFRAME 오픈콜 페이지 열기")} <ArrowUpRight size={14} aria-hidden="true" /></a>;
  if (state === "loading") return <p className="uc-note" role="status">{tx(locale, "Loading open calls…", "공고를 불러오는 중이에요…")}</p>;
  if (state === "error") return <div className="empty-state"><h3>{tx(locale, "Open calls could not be loaded here.", "지금은 공고를 불러오지 못했어요.")}</h3><p>{tx(locale, "You can read them where applications are taken.", "접수 페이지에서 바로 보실 수 있어요.")}</p>{joinLink}</div>;

  const sorted = sortCalls(calls, now);
  const current = sorted.filter((call) => callState(call, now) !== "closed");
  const past = sorted.filter((call) => callState(call, now) === "closed").slice(0, pastShown);
  return <div className="uc">
    {current.length > 0
      ? current.map((call) => <CallCard key={call.id} locale={locale} call={call} calls={calls} now={now} />)
      : <div className="empty-state"><h3>{tx(locale, "Nothing is open right now.", "지금 모집 중인 공고가 없어요.")}</h3><p>{tx(locale, "The next UNFRAME open call will appear here as soon as it is posted.", "다음 UNFRAME 오픈콜이 올라오면 바로 이곳에 보여요.")}</p></div>}
    {past.length > 0 && <section className="uc-past"><h3>{tx(locale, "Past calls", "지난 모집")}</h3><ul>{past.map((call) => <li key={call.id}><span>{call.title}</span>{call.closesAt && <time dateTime={call.closesAt}>{tx(locale, `Closed ${callDay(call.closesAt)}`, `${callDay(call.closesAt)} 마감`)}</time>}</li>)}</ul></section>}
    <p className="uc-note">{tx(locale, "Applications are taken on the UNFRAME open call page. Times are Korean time.", "지원서는 UNFRAME 오픈콜 페이지에서 받아요. 날짜는 한국 시간 기준이에요.")}</p>
  </div>;
}
