"use client";

import Link from "next/link";
import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { readableDate, supportApi, supportError } from "../../artist-support/client";
import { supportLimits, toKstInput, type FeedbackRecord, type GuestTable, type TableApplication } from "../../artist-support/model";

type T = (ko: string, en: string) => string;
type AdminData = { requests: FeedbackRecord[]; events: GuestTable[] };
type Form = { id: string; title: string; guest: string; intro: string; place: string; opensAt: string; closesAt: string; startsAt: string; seats: number };
const blank: Form = { id: "", title: "", guest: "", intro: "", place: "", opensAt: "", closesAt: "", startsAt: "", seats: 6 };
const model = (item: GuestTable): Form => ({
  id: item.id, title: item.title, guest: item.guest, intro: item.intro, place: item.place, seats: item.seats,
  opensAt: toKstInput(item.opensAt), closesAt: toKstInput(item.closesAt), startsAt: toKstInput(item.startsAt),
});

export function SupportAdmin() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  return <main className="admin-page"><div className="admin-wrap"><aside className="admin-nav">
    <span className="dash-label">UNFRAME / U.A.U</span><Link href="/admin">{t("관리자 홈", "Admin home")}</Link>
    <a href="#feedback">{t("갤러리 피드백", "Gallery feedback")}</a><a href="#tables">{t("초청 오픈테이블", "Guest Open Table")}</a>
  </aside><section className="admin-main support-layout">
    <h1>{t("작가 피드백 · 초청 오픈테이블", "Artist feedback and Guest Open Table")}</h1>
    {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> :
      user ? <StaffPanel key={user.uid} user={user} locale={locale} t={t} /> : <Link className="button button-quiet" href="/login">{t("로그인", "Sign in")}</Link>}
  </section></div></main>;
}

function StaffPanel({ user, locale, t }: { user: User; locale: "en" | "ko"; t: T }) {
  const [data, setData] = useState<AdminData>(), [error, setError] = useState<unknown>(), [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false), [form, setForm] = useState<Form>(blank), [review, setReview] = useState<GuestTable>();
  const load = useCallback(async () => {
    try { setData(await supportApi<AdminData>("admin", user)); setError(undefined); }
    catch (err) { setError(err); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);

  async function change(input: Record<string, string | number>, text: string, reset = false) {
    if (busy) return;
    setBusy(true); setError(undefined); setNotice("");
    try { await supportApi("admin", user, input); setNotice(text); if (reset) setForm(blank); await load(); }
    catch (err) { setError(err); }
    finally { setBusy(false); }
  }
  const update = (field: keyof Form, value: string | number) => setForm(item => ({ ...item, [field]: value }));
  return <>
    {error !== undefined && <p role="alert">{supportError(error, t)} <button type="button" className="button button-quiet" onClick={() => void load()}>{t("다시 확인", "Retry")}</button></p>}
    {notice && <p role="status">{notice}</p>}
    {!data && error === undefined && <p>{t("운영 화면을 불러오는 중…", "Loading program desk…")}</p>}
    {data !== undefined && <>
      <section id="feedback" className="support-block">
        <h2>{t("답변을 기다리는 신청", "Feedback awaiting a reply")}</h2>
        {!data.requests.length && <p>{t("아직 들어온 신청이 없어요.", "No pending feedback requests.")}</p>}
        {data.requests.map(item => <ReplyForm key={item.id} item={item} t={t} busy={busy} submit={reply => change({ action: "answer", id: item.id, reply }, t("작가가 볼 수 있게 답변을 저장했어요.", "Reply saved for the artist."))} />)}
      </section>
      <section id="tables" className="support-block">
        <h2>{t("초청 오픈테이블", "Guest Open Table")}</h2>
        <p>{t("일정과 초청 손님이 확정되면 저장하고, 아래 목록에서 ‘공개하고 신청 받기’를 눌러 주세요. 처음 저장한 일정은 공개되지 않아요.", "Save the guest and dates once confirmed. Use Publish and accept applications below when ready. New events stay private.")}</p>
        <form onSubmit={e => { e.preventDefault(); void change({ action: "save_table", ...form }, t("일정을 저장했어요.", "Session saved."), true); }}>
          <h3>{form.id ? t("일정 수정", "Edit session") : t("새 일정 초안", "New session draft")}</h3>
          <div className="support-columns">
            <label>{t("제목", "Title")}<input required value={form.title} onChange={e => update("title", e.target.value)} maxLength={supportLimits.title} /></label>
            <label>{t("초청 손님", "Guest")}<input required value={form.guest} onChange={e => update("guest", e.target.value)} maxLength={supportLimits.guest} /></label>
            <label>{t("장소", "Place")}<input required value={form.place} onChange={e => update("place", e.target.value)} maxLength={supportLimits.place} /></label>
            <label>{t("참가 인원", "Capacity")}<input required type="number" min={1} max={50} value={form.seats} onChange={e => update("seats", Number(e.target.value))} /></label>
            <label>{t("신청 시작 (한국 시간)", "Applications open (KST)")}<input required type="datetime-local" value={form.opensAt} onChange={e => update("opensAt", e.target.value)} /></label>
            <label>{t("신청 마감 (한국 시간)", "Applications close (KST)")}<input required type="datetime-local" value={form.closesAt} onChange={e => update("closesAt", e.target.value)} /></label>
            <label>{t("행사 시작 (한국 시간)", "Session starts (KST)")}<input required type="datetime-local" value={form.startsAt} onChange={e => update("startsAt", e.target.value)} /></label>
          </div>
          <label>{t("소개 (선택)", "Description (optional)")}<textarea rows={4} value={form.intro} onChange={e => update("intro", e.target.value)} maxLength={supportLimits.intro} /></label>
          <div className="support-actions">
            <button type="submit" className="button button-blue" disabled={busy}>{form.id ? t("변경 저장", "Save edits") : t("초안 저장", "Save draft")}</button>
            {form.id && <button type="button" className="button button-quiet" onClick={() => setForm(blank)}>{t("편집 취소", "Cancel edit")}</button>}
          </div>
        </form>
        {data.events.map(item => <article key={item.id} className="support-record">
          <p className="support-metadata">{item.published ? item.isOpen ? t("공개 · 신청 중", "Public · open") : t("공개 · 신청 받지 않음", "Public · not accepting applications") : t("비공개", "Private")} · {readableDate(item.startsAt, locale)}</p>
          <h3>{item.title}</h3><p>{item.guest}</p>
          <div className="support-actions">
            <button className="button button-quiet" type="button" disabled={busy} onClick={() => { setForm(model(item)); }}>{t("일정 수정", "Edit session")}</button>
            <button className="button button-quiet" type="button" disabled={busy} onClick={() => setReview(item)}>{t("신청자 보기", "Review applications")}</button>
            {(!item.published || item.closed) && <button className="button button-blue" type="button" disabled={busy} onClick={() => {
              if (window.confirm(t("이 일정을 공개하고 설정한 신청 기간에 신청을 받을까요?", "Publish this session and accept applications during the set dates?"))) void change({ action: "table_state", id: item.id, state: "publish" }, t("공개 일정에 반영했어요.", "Public schedule updated."));
            }}>{t("공개하고 신청 받기", "Publish and accept applications")}</button>}
            {item.published && !item.closed && <button className="button button-quiet" type="button" disabled={busy} onClick={() => {
              if (window.confirm(t("지금 신청을 마감할까요?", "Close applications now?"))) void change({ action: "table_state", id: item.id, state: "close" }, t("신청을 마감했어요.", "Applications closed."));
            }}>{t("지금 신청 마감", "Close applications now")}</button>}
            {item.published && <button className="button button-quiet" type="button" disabled={busy} onClick={() => {
              if (window.confirm(t("일정을 공개 페이지에서 내릴까요? 신청 내역은 남아요.", "Hide this session from the public page? Applications are kept."))) void change({ action: "table_state", id: item.id, state: "hide" }, t("일정을 비공개로 바꿨어요.", "Session hidden."));
            }}>{t("공개 페이지에서 내리기", "Hide from public page")}</button>}
          </div>
        </article>)}
      </section>
      {review && <Review key={review.id} item={review} user={user} t={t} />}
    </>}
  </>;
}

function ReplyForm({ item, t, busy, submit }: { item: FeedbackRecord; t: T; busy: boolean; submit: (value: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  return <article className="support-record">
    <p className="support-metadata">{item.artistName || t("작가 계정", "Artist account")} · {item.mode === "written" ? t("서면 피드백", "Written feedback") : t("인사동 방문 희망", "In-person request")}</p>
    <h3>{item.question}</h3><p>{item.works}</p>
    <form onSubmit={e => { e.preventDefault(); void submit(value); }}>
      <label>{t("답변 또는 방문 일정 안내", "Reply or proposed appointment")}<textarea value={value} onChange={e => setValue(e.target.value)} maxLength={supportLimits.reply} required rows={5} /></label>
      <button className="button button-blue" type="submit" disabled={busy}>{t("작가에게 답변 공개", "Show reply to this artist")}</button>
    </form>
  </article>;
}

function Review({ item, user, t }: { item: GuestTable; user: User; t: T }) {
  const [entries, setEntries] = useState<{ applications: TableApplication[]; limited: boolean }>();
  const [error, setError] = useState<unknown>(), [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setEntries(await supportApi("review", user, undefined, item.id)); setError(undefined); }
    catch (err) { setError(err); }
  }, [user, item.id]);
  useEffect(() => { void load(); }, [load]);
  return <section className="support-block">
    <h2>{item.title} · {t("신청자 보기", "Review applications")}</h2>
    {error !== undefined && <p role="alert">{supportError(error, t)}</p>}{notice && <p role="status">{notice}</p>}
    {entries?.applications.length === 0 && <p>{t("아직 신청이 없어요.", "No applications yet.")}</p>}
    {entries?.limited && <p role="alert">{t("상한에 도달해 이 화면에는 500건까지만 보여요.", "This view is limited to 500 applications.")}</p>}
    {entries?.applications.map(entry => <DecisionForm key={entry.id + entry.updatedAt} entry={entry} t={t} busy={busy} submit={async (status, reply) => {
      if (busy) return;
      setBusy(true); setNotice(""); setError(undefined);
      try { await supportApi("review", user, { action: "decision", id: entry.id, status, reply }); setNotice(t("신청 내역에 결과를 저장했어요.", "Result saved to the applicant’s account.")); await load(); }
      catch (err) { setError(err); }
      finally { setBusy(false); }
    }} />)}
  </section>;
}

function DecisionForm({ entry, t, busy, submit }: { entry: TableApplication; t: T; busy: boolean; submit: (status: string, reply: string) => Promise<void> }) {
  const [status, setStatus] = useState(entry.status === "received" ? "" : entry.status);
  const [reply, setReply] = useState(entry.reply);
  return <article className="support-record">
    <h3>{entry.artistName || t("작가 계정", "Artist account")}</h3><p>{entry.story}</p><p>{entry.question}</p>
    <form onSubmit={e => { e.preventDefault(); void submit(status, reply); }}>
      <label>{t("참가 결과", "Result")}<select required value={status} onChange={e => setStatus(e.target.value === "selected" ? "selected" : e.target.value === "not_selected" ? "not_selected" : "")}>
        <option value="">{t("선택", "Choose")}</option><option value="selected">{t("참가 선정", "Selected")}</option><option value="not_selected">{t("미선정", "Not selected")}</option>
      </select></label>
      <label>{t("신청자에게 보여줄 안내 (선택)", "Private note to the applicant (optional)")}<textarea value={reply} onChange={e => setReply(e.target.value)} maxLength={supportLimits.decision} rows={3} /></label>
      <button className="button button-blue" type="submit" disabled={busy}>{t("결과 저장", "Save result")}</button>
    </form>
  </article>;
}
