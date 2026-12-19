"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { readableDate, supportApi, supportError, SupportError } from "../artist-support/client";
import { supportLimits, type GuestTable, type TableApplication } from "../artist-support/model";

type T = (ko: string, en: string) => string;
type History = { artist: boolean; applications: (TableApplication & { eventTitle: string })[] };

export function OpenTable() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const [events, setEvents] = useState<GuestTable[]>();
  const [error, setError] = useState<unknown>();
  const load = useCallback(async () => {
    setError(undefined);
    try { setEvents((await supportApi<{ events: GuestTable[] }>("tables")).events); }
    catch (err) { setError(err); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const open = (events ?? []).some(item => item.isOpen);
  return <main className="page-wrap inner-page support-layout support-public">
    <header className="public-record-heading uau-intro">
      <h1>{t("초청 오픈테이블", "Guest Open Table")}</h1>
      <p>{t("작가나 갤러리 대표를 초대해 작업 이야기를 나눠요. 만나는 날이 정해지면, 지금 작업에서 고민하는 일과 그분께 묻고 싶은 질문을 받아요.", "Meet an invited artist or gallery director and talk about your work. When a date opens, tell us what you’re working through and what you’d like to ask.")}</p>
      <p>{t("비정기 · 참가비와 오브 없음 · 멤버십 피드백 횟수와 별개", "Occasional sessions · No fee or Orbs · Separate from member feedback")}</p>
    </header>
    {error !== undefined && <section className="support-block"><p role="alert">{supportError(error, t)}</p><button type="button" className="button button-quiet" onClick={() => void load()}>{t("일정 다시 불러오기", "Retry schedule")}</button></section>}
    {events === undefined && error === undefined && <p>{t("일정 확인 중…", "Checking sessions…")}</p>}
    {events?.length === 0 && error === undefined && <section className="support-block"><h2>{t("아직 공개된 일정이 없어요.", "No sessions have been announced yet.")}</h2><p>{t("초청 손님과 날짜가 정해지면 이 페이지에서 알려드려요.", "Dates and guests will appear here when confirmed.")}</p></section>}
    {!loading && user
      ? <ArtistTables key={user.uid} events={error === undefined ? events ?? [] : []} user={user} t={t} locale={locale} />
      : (events ?? []).map(item => <TableInfo key={item.id} event={item} t={t} locale={locale}>{item.isOpen && !loading &&
        <Link href="/login?intent=open-table" className="button button-blue">{t("작가 계정으로 로그인하고 신청하기", "Sign in as an artist to apply")}</Link>}</TableInfo>)}
    {!open && <Link className="text-link" href="/membership">{t("유료 작가 멤버십의 정기 피드백 보기", "See regular feedback for paid artist members")}</Link>}
  </main>;
}

function TableInfo({ event, t, locale, children }: { event: GuestTable; t: T; locale: "ko" | "en"; children?: React.ReactNode }) {
  return <section className="support-block">
    <p className="support-metadata">{event.isOpen ? t("신청 받는 중", "Applications open") : t("현재 신청을 받지 않아요", "Not accepting applications")}</p>
    <h2>{event.title}</h2><p>{event.guest}</p>{event.intro && <p className="support-answer">{event.intro}</p>}
    <p>{readableDate(event.startsAt, locale)} · {event.place} · {t(`정원 ${event.seats}명`, `Capacity: ${event.seats}`)}</p>
    {event.isOpen && <p>{t("신청 마감", "Applications close")}: {readableDate(event.closesAt, locale)}</p>}
    {children}
  </section>;
}

function ArtistTables({ events, user, t, locale }: { events: GuestTable[]; user: User; t: T; locale: "ko" | "en" }) {
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState<unknown>();
  const load = useCallback(async () => {
    setError(undefined);
    try { setHistory(await supportApi<History>("applications", user)); }
    catch (err) { setError(err); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  return <>
    {error !== undefined && <p role="alert">{supportError(error, t)} <button className="button button-quiet" type="button" onClick={() => void load()}>{t("신청 내역 다시 확인", "Retry applications")}</button></p>}
    {events.map(item => <TableInfo key={item.id} event={item} t={t} locale={locale}>
      {item.isOpen && history && !history.artist && <p>{t("작가 계정에서 신청할 수 있어요.", "Use an artist account to apply.")}</p>}
      {item.isOpen && history?.artist && !history.applications.some(entry => entry.eventId === item.id) && <ApplyForm event={item} user={user} t={t} reload={load} />}
    </TableInfo>)}
    {Boolean(history?.applications.length) && <section className="support-block"><h2>{t("내 신청 내역", "My applications")}</h2>
      {history?.applications.map(item => <article className="support-record" key={item.id}>
        <p className="support-metadata">{item.status === "selected" ? t("참가 선정", "Selected") : item.status === "not_selected" ? t("이번에는 미선정", "Not selected") : t("접수", "Received")}</p>
        <h3>{item.eventTitle || t("초청 오픈테이블", "Guest Open Table")}</h3><p>{item.question}</p>{item.reply && <p>{item.reply}</p>}
      </article>)}
    </section>}
  </>;
}

function ApplyForm({ event, user, t, reload }: { event: GuestTable; user: User; t: T; reload: () => Promise<void> }) {
  const [story, setStory] = useState(""), [question, setQuestion] = useState(""), [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [done, setDone] = useState(false);
  return done ? <p role="status">{t("신청했어요. 선정 결과는 내 신청 내역에서 확인할 수 있어요.", "Application received. Check My applications for the result.")}</p>
    : <form onSubmit={async e => {
      e.preventDefault(); if (busy) return;
      setBusy(true); setError(undefined);
      try { await supportApi("applications", user, { action: "apply", eventId: event.id, story, question }); setDone(true); await reload(); }
      catch (err) { setError(err); if (err instanceof SupportError && err.code === "applied") await reload(); }
      finally { setBusy(false); }
    }}>
      <label>{t("요즘 작업에서 막힌 점이나 나누고 싶은 이야기", "What are you working through right now?")}<textarea value={story} onChange={e => setStory(e.target.value)} maxLength={supportLimits.story} rows={4} required /></label>
      <label>{t("초청 손님에게 묻고 싶은 질문", "What would you ask the guest?")}<textarea value={question} onChange={e => setQuestion(e.target.value)} maxLength={supportLimits.question} rows={3} required /></label>
      <p className="support-metadata">{t("신청 내용은 참가 검토를 위해 담당 운영팀만 봐요. 전화번호나 주소는 적지 않아도 돼요.", "Only the program team reviews applications. Please leave out personal contact details.")}</p>
      {error !== undefined && <p role="alert">{supportError(error, t)}</p>}
      <button className="button button-blue" type="submit" disabled={busy}>{busy ? t("보내는 중…", "Sending…") : t("무료로 신청하기", "Apply at no cost")}</button>
    </form>;
}
