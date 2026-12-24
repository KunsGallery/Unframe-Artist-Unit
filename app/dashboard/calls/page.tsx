"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, FileText, LockKeyhole, Plus, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../auth-provider";
import { MetaLine } from "../../components";
import { useLanguage } from "../../i18n-provider";
import { tx, type Locale } from "../../i18n-shared";
import { DashboardSidebar } from "../dashboard-sidebar";
import { CallPrepError, MAX_CALL_REQUIREMENTS, callDeadlineDays, type CallFields, type CallPdfRecord, type SavedCall } from "./call-prep-model";
import {
  addManualSavedCall, addSavedCallRequirement, getPublicCallBookmarks, importSavedCall, removeSavedCallRequirement,
  setSavedCallRequirement, subscribeSavedCalls, updateSavedCallDetails, type PublicCallBookmark,
} from "./call-prep-store";
import { saveUnframeCall, useUnframeCalls } from "../../unframe-calls/client";
import { callDay, callState, savedTargetId, sortCalls, type UnframeCall } from "../../unframe-calls/model";
import "./calls.css";

const blankDraft: CallFields = { title: "", sourceUrl: "", deadline: "" };
type LoadState = { uid: string; entries: SavedCall[]; state: "ready" | "error" };
type Feedback = { text: string; error?: boolean };
function trouble(error: unknown, locale: Locale) {
  switch (error instanceof CallPrepError ? error.code : "") {
    case "title": return tx(locale, "Enter the call name.", "공고 이름을 입력해 주세요.");
    case "deadline": return tx(locale, "Enter a valid deadline date.", "마감일을 올바른 날짜로 입력해 주세요.");
    case "source": return tx(locale, "Use a link that starts with https:// or http://.", "https:// 또는 http://로 시작하는 링크를 입력해 주세요.");
    case "requirement": return tx(locale, "Enter a requirement first.", "준비할 항목을 먼저 적어 주세요.");
    case "requirement_limit": return tx(locale, "A checklist can hold up to 30 items.", "공고 하나에 최대 30개까지 적을 수 있어요.");
    case "not_found": return tx(locale, "This call is no longer available.", "이 공고를 더 이상 불러올 수 없어요.");
    default: return tx(locale, "Couldn't save or load that change. Try again in a moment.", "공고 정보를 저장하거나 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
}

function Deadline({ locale, date }: { locale: Locale; date: string }) {
  const days = callDeadlineDays(date);
  return <span className="call-prep-deadline" data-urgent={days !== null && days >= 0 && days <= 3}>
    <CalendarDays size={15} aria-hidden="true" />
    {days === null ? tx(locale, "No deadline set", "마감일 미입력") : <>
      <time dateTime={date}>{date}</time>
      <strong>{days === 0 ? tx(locale, "Today", "오늘 마감") : days > 0 ? `D-${days}` : tx(locale, "Past deadline", "마감일 지남")}</strong>
    </>}
  </span>;
}

function CallDetailsForm({ locale, initial, onSave, onCancel }: {
  locale: Locale; initial: CallFields; onSave: (fields: CallFields) => Promise<unknown>; onCancel: () => void;
}) {
  const [fields, setFields] = useState<CallFields>({ title: initial.title, sourceUrl: initial.sourceUrl, deadline: initial.deadline });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (key: keyof CallFields, value: string) => setFields(current => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError("");
    try { await onSave(fields); }
    catch (err) { setError(trouble(err, locale)); }
    finally { setSaving(false); }
  }
  return <form className="call-prep-form" onSubmit={submit}>
    <div className="call-prep-field-grid">
      <label>{tx(locale, "Call name", "공고 이름")} <input required maxLength={180} value={fields.title} onChange={event => change("title", event.currentTarget.value)} /></label>
      <label>{tx(locale, "Deadline date", "마감일")} <input type="date" min="2000-01-01" max="2199-12-31" value={fields.deadline} onChange={event => change("deadline", event.currentTarget.value)} /></label>
      <label className="call-prep-link-field">{tx(locale, "Original link (optional)", "공고 원문 링크 (선택)")} <input type="url" inputMode="url" placeholder="https://" maxLength={1000} value={fields.sourceUrl} onChange={event => change("sourceUrl", event.currentTarget.value)} /></label>
    </div>
    {error && <p className="call-prep-feedback" role="alert">{error}</p>}
    <div className="call-prep-actions"><button className="button button-blue" type="submit" disabled={saving}>{saving ? tx(locale, "Saving…", "저장 중…") : tx(locale, "Save call", "공고 저장")}</button><button className="call-prep-text-button" type="button" onClick={onCancel} disabled={saving}>{tx(locale, "Cancel", "취소")}</button></div>
  </form>;
}

function PdfEntry({ locale, entry }: { locale: Locale; entry: CallPdfRecord }) {
  const datetime = new Date(entry.recordedAt);
  return <div className="call-prep-pdf-entry"><FileText size={18} aria-hidden="true" /><div><strong>{entry.filename}</strong>
    <small>{entry.preset && `${entry.preset} · `}<time dateTime={datetime.toISOString()}>{new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(datetime)} KST</time></small>
  </div></div>;
}

function CallCard({ uid, locale, entry, liveDeadline }: { uid: string; locale: Locale; entry: SavedCall; liveDeadline: string }) {
  const { requirements, pdfHistory } = entry.preparation;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Feedback>();
  const done = requirements.filter(item => item.done).length;
  const title = entry.title || tx(locale, "Untitled call", "제목 미입력");
  const [latest, ...past] = pdfHistory;
  const heading = "saved-call-" + entry.id;

  async function perform(task: () => Promise<unknown>, confirmation?: string) {
    if (pending) return false;
    setPending(true); setNotice(undefined);
    try { await task(); if (confirmation) setNotice({ text: confirmation }); return true; }
    catch (error) { setNotice({ text: trouble(error, locale), error: true }); return false; }
    finally { setPending(false); }
  }

  async function addRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await perform(() => addSavedCallRequirement(uid, entry.id, label))) setLabel("");
  }

  return <article className="call-prep-card" aria-labelledby={heading}>
    <header className="call-prep-card-header">
      <div><span className="call-prep-overline">{entry.sourceKind === "manual" ? tx(locale, "Added by you", "직접 추가") : tx(locale, "Saved from U.A.U.", "U.A.U.에서 저장")}</span>
        <h2 id={heading}>{title}</h2>
        <Deadline locale={locale} date={entry.deadline} />
        {liveDeadline && liveDeadline !== entry.deadline && <p className="call-prep-live" role="status">{tx(locale, `The call now closes on ${liveDeadline}.`, `지금 공고의 마감일은 ${liveDeadline}이에요.`)}</p>}
      </div>
      <div className="call-prep-actions call-prep-card-actions">
        {entry.sourceUrl && <a className="call-prep-text-button" href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">{tx(locale, "Read original", "공고 원문")} <ArrowUpRight size={15} aria-hidden="true" /></a>}
        <button className="call-prep-text-button" type="button" onClick={() => setEditing(open => !open)} aria-expanded={editing}>{tx(locale, "Edit call details", "공고 정보 수정")}</button>
      </div>
    </header>
    {editing && <div className="call-prep-card-edit"><CallDetailsForm locale={locale} initial={entry}
      onCancel={() => setEditing(false)} onSave={async fields => {
        await updateSavedCallDetails(uid, entry.id, fields); setEditing(false);
        setNotice({ text: tx(locale, "Call details saved.", "공고 정보를 저장했어요.") });
      }} /></div>}
    <div className="call-prep-card-body">
      <section className="call-prep-check">
        <h3>{tx(locale, "Requirements checklist", "제출 준비 체크리스트")} <span>{done}/{requirements.length}</span></h3>
        {requirements.length ? <ul>{requirements.map(item => <li key={item.id}>
          <label data-done={item.done}><input type="checkbox" checked={item.done} disabled={pending} onChange={event => {
            const checked = event.currentTarget.checked;
            void perform(() => setSavedCallRequirement(uid, entry.id, item.id, checked));
          }} /><span>{item.label}</span></label>
          <button className="call-prep-icon-button" type="button" disabled={pending} onClick={() => void perform(() => removeSavedCallRequirement(uid, entry.id, item.id))} aria-label={tx(locale, `Remove ${item.label}`, `${item.label} 삭제`)}><X size={16} aria-hidden="true" /></button>
        </li>)}</ul> : <p>{tx(locale, "Add what the call asks for: a CV, a bio or work images.", "CV, 작가노트, 작품 이미지 등 이 공고에 필요한 항목을 적어 보세요.")}</p>}
        {requirements.length < MAX_CALL_REQUIREMENTS && <form className="call-prep-requirement-form" onSubmit={addRequirement}>
          <input aria-label={tx(locale, "New checklist item", "새 체크리스트 항목")} maxLength={160} placeholder={tx(locale, "New item", "새 항목")} value={label} onChange={event => setLabel(event.currentTarget.value)} />
          <button className="call-prep-text-button" disabled={pending || !label.trim()} type="submit"><Plus size={16} aria-hidden="true" />{tx(locale, "Add", "추가")}</button>
        </form>}
      </section>
      <section className="call-prep-pdf"><h3>{tx(locale, "Submission PDF", "제출용 PDF")}</h3>
        {latest ? <><span className="call-prep-overline">{tx(locale, "Latest confirmed save", "최근 확인한 저장")}</span><PdfEntry locale={locale} entry={latest} /></> :
          <p>{tx(locale, "No PDF save recorded yet.", "아직 기록한 PDF가 없어요.")}</p>}
        {past.length > 0 && <details><summary>{tx(locale, "Earlier records", "이전 기록")} ({past.length})</summary><ul>{past.map(item => <li key={item.id}><PdfEntry locale={locale} entry={item} /></li>)}</ul></details>}
        <Link className="call-prep-pot-link" href={"/dashboard/portfolio?call=" + encodeURIComponent(entry.id)}>{tx(locale, "Make a PDF for this call", "이 공고용 PDF 만들기")} <ArrowRight size={15} aria-hidden="true" /></Link>
        <p className="call-prep-file-note">{tx(locale, "PDFs stay on your device. Only the filename, format and confirmation time appear here.", "PDF 파일은 기기에 저장돼요. 여기에는 파일명, 형식, 저장을 확인한 시각만 남아요.")}</p>
      </section>
    </div>
    {notice && <p className="call-prep-feedback" role={notice.error ? "alert" : "status"}>{notice.text}</p>}
  </article>;
}

function SavedCalls({ uid, locale }: { uid: string; locale: Locale }) {
  const [load, setLoad] = useState<LoadState>();
  const [retry, setRetry] = useState(0);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<Feedback>();
  const [bookmarks, setBookmarks] = useState<PublicCallBookmark[] | null>(null);
  const [working, setWorking] = useState("");
  const { calls: unframeCalls, now } = useUnframeCalls();

  useEffect(() => {
    try {
      return subscribeSavedCalls(uid, entries => setLoad({ uid, entries, state: "ready" }),
        () => setLoad({ uid, entries: [], state: "error" }));
    } catch { setLoad({ uid, entries: [], state: "error" }); }
  }, [uid, retry]);

  const mine = load?.uid === uid ? load : undefined;
  const entries = mine?.entries ?? [];
  const unseen = bookmarks?.filter(row => !entries.some(entry => entry.sourceKind === "uau_opportunity" && entry.targetId === row.id));
  const liveDeadlines = new Map(unframeCalls.map(call => [savedTargetId(call.id), callDay(call.closesAt)]));
  const newCalls = mine?.state === "ready" ? sortCalls(unframeCalls, now).filter(call => callState(call, now) !== "closed" && !entries.some(entry => entry.targetId === savedTargetId(call.id))) : [];
  async function addUnframeCall(call: UnframeCall) {
    if (working) return;
    setWorking(call.id); setNotice(undefined);
    try {
      await saveUnframeCall(uid, call);
      setNotice({ text: tx(locale, "Call added to your preparation list.", "공고를 내 준비 목록에 추가했어요.") });
    } catch (error) { setNotice({ text: trouble(error, locale), error: true }); }
    finally { setWorking(""); }
  }
  async function importAction(item?: PublicCallBookmark) {
    if (working) return;
    setWorking(item?.id ?? "load"); setNotice(undefined);
    try {
      if (item) {
        await importSavedCall(uid, item.id);
        setBookmarks(current => current?.filter(record => record.id !== item.id) ?? []);
        setNotice({ text: tx(locale, "Call added to your preparation list.", "공고를 내 준비 목록에 추가했어요.") });
      } else setBookmarks(await getPublicCallBookmarks(uid));
    } catch (error) { setNotice({ text: trouble(error, locale), error: true }); }
    finally { setWorking(""); }
  }

  return <main className="dashboard-page"><div className="dashboard-wrap">
    <DashboardSidebar active="calls" />
    <section className="dashboard-main call-prep">
      <header className="dashboard-top call-prep-top"><div>
        <MetaLine>MY U.A.U / OPEN CALLS</MetaLine>
        <h1>{tx(locale, "Saved calls", "저장한 공고")}</h1>
        <p>{tx(locale, "Keep the deadline, what to prepare and your PDF records together for each call.", "공고마다 마감일과 준비할 것, 제출용 PDF 기록을 한곳에 모아두세요.")}</p>
      </div></header>
      <div className="call-prep-privacy"><LockKeyhole size={16} aria-hidden="true" /><p>{tx(locale,
        "This list isn't public. D-days use Korea time; confirm the exact cutoff in the original post. Nothing here submits an application or sends a reminder.",
        "내 준비 목록은 공개되지 않아요. D-day는 한국 시간 기준이니 정확한 마감 시각은 공고 원문을 확인해 주세요. 지원서나 마감 알림을 보내지는 않아요.")}</p></div>
      {newCalls.length > 0 && <section className="call-prep-panel call-prep-unframe">
        <h2>{tx(locale, "UNFRAME open calls", "UNFRAME 오픈콜")}</h2>
        <ul className="call-prep-imports">{newCalls.map(call => <li key={call.id}><span>{call.title}<Deadline locale={locale} date={callDay(call.closesAt)} /></span><button type="button" className="call-prep-text-button" disabled={!!working} onClick={() => void addUnframeCall(call)}><Plus size={16} aria-hidden="true" />{tx(locale, "Add to preparation", "준비 목록에 추가")}</button></li>)}</ul>
      </section>}
      <div className="call-prep-actions call-prep-toolbar">
        <button type="button" className="button button-blue" onClick={() => setAdding(open => !open)} aria-expanded={adding}><Plus size={16} aria-hidden="true" />{tx(locale, "Add a call", "공고 직접 추가")}</button>
        <button type="button" className="call-prep-text-button" disabled={!!working} onClick={() => void importAction()}>{working === "load" ? tx(locale, "Checking…", "확인 중…") : tx(locale, "Find previous bookmarks", "기존 저장 공고 보기")}</button>
      </div>
      {adding && <section className="call-prep-panel"><h2>{tx(locale, "Add an outside call", "공고 직접 추가")}</h2><CallDetailsForm locale={locale} initial={blankDraft} onCancel={() => setAdding(false)}
        onSave={async fields => {
          await addManualSavedCall(uid, fields); setAdding(false);
          setNotice({ text: tx(locale, "Call added to your preparation list.", "공고를 내 준비 목록에 추가했어요.") });
        }} /></section>}
      {unseen && <section className="call-prep-panel">
        <h2>{tx(locale, "Recently saved on U.A.U.", "U.A.U.에서 저장한 공고")}</h2>
        {unseen.length ? <ul className="call-prep-imports">{unseen.map(item => <li key={item.id}><span>{item.title}</span><button type="button" className="call-prep-text-button" disabled={!!working} onClick={() => void importAction(item)}>{tx(locale, "Add to preparation", "준비 목록에 추가")}</button></li>)}</ul> :
          <p>{tx(locale, "No other public bookmarks. You can still add any call above.", "추가할 공개 공고가 없어요. 위에서 공고를 직접 추가할 수 있어요.")}</p>}
      </section>}
      {notice && <p className="call-prep-feedback" role={notice.error ? "alert" : "status"}>{!notice.error && <Check size={16} aria-hidden="true" />}{notice.text}</p>}
      {!mine ? <p className="call-prep-empty" role="status">{tx(locale, "Loading your calls…", "저장한 공고를 불러오는 중…")}</p> : mine.state === "error" ?
        <div className="call-prep-empty"><p role="alert">{tx(locale, "Couldn't load your saved calls.", "저장한 공고를 불러오지 못했어요.")}</p><button className="call-prep-text-button" type="button" onClick={() => { setLoad(undefined); setRetry(value => value + 1); }}>{tx(locale, "Try again", "다시 시도")}</button></div>
        : entries.length === 0 ? <p className="call-prep-empty">{tx(locale, "No calls yet. Add the first one you want to prepare for.", "아직 저장한 공고가 없어요. 지원을 준비하고 싶은 공고부터 추가해 보세요.")}</p> :
        <div className="call-prep-entries">{entries.map(entry => <CallCard key={entry.id} uid={uid} locale={locale} entry={entry} liveDeadline={liveDeadlines.get(entry.targetId) || ""} />)}</div>}
    </section>
  </div></main>;
}

export default function SavedCallsPage() {
  const { locale } = useLanguage();
  const { user, loading } = useAuth();
  if (loading) return <main className="dashboard-page"><div className="auth-guard" role="status">{tx(locale, "Checking your account…", "계정을 확인하고 있습니다…")}</div></main>;
  if (!user) return <main className="dashboard-page"><div className="auth-guard call-prep-auth">
    <LockKeyhole size={22} aria-hidden="true" /><h1>{tx(locale, "Saved calls", "저장한 공고")}</h1>
    <p>{tx(locale, "Sign in to see your private preparation list.", "내 공고 준비 목록은 로그인 후 볼 수 있어요.")}</p>
    <Link className="button button-blue" href="/login">{tx(locale, "Sign in", "로그인")}</Link>
  </div></main>;
  return <SavedCalls key={user.uid} uid={user.uid} locale={locale} />;
}
