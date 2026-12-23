"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "../../../auth-provider";
import { useLanguage } from "../../../i18n-provider";
import { tx } from "../../../i18n-shared";
import { db } from "../../../firebase-client";
import { DashboardSidebar } from "../../dashboard-sidebar";
import {
  applicationStatuses, applicationsCsv, cleanEmails, confirmationMail, deskProblems, exhibitProblems, fairLimits, mailtoLink,
  newLocalId, paymentStatuses, readyToPublish, worksCsv, workSize, type ApplicationStatus, type FairApplication, type FairDesk, type PaymentStatus,
} from "../../../fair-desk/model";
import { fairStore } from "../../../fair-desk/store";
import { downloadText, exhibitLabel, paymentLabel, priceDisplayLabel, problemMessages, saveError, statusLabel, type T } from "../../../fair-desk/labels";

type Tab = "notice" | "applications" | "exhibits" | "publish";

export function FairConsole({ fairId }: { fairId: string }) {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="fairs" />
    <section className="dashboard-main support-layout">
      <Link className="text-link" href="/dashboard/fairs">{t("← 아트페어 목록", "← Art fairs")}</Link>
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user
        ? <ConsoleBody key={user.uid} user={user} fairId={fairId} t={t} locale={locale} />
        : <Link className="button button-blue" href="/login?intent=fairs">{t("로그인하기", "Sign in")}</Link>}
    </section></div></main>;
}

function ConsoleBody({ user, fairId, t, locale }: { user: User; fairId: string; t: T; locale: "ko" | "en" }) {
  const [desk, setDesk] = useState<FairDesk | null>();
  const [apps, setApps] = useState<FairApplication[]>([]);
  const [tab, setTab] = useState<Tab>("applications");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!db) return;
    setError("");
    try {
      const store = fairStore(db);
      const found = await store.desk(fairId);
      setDesk(found);
      if (found) setApps(await store.applications(fairId));
    } catch (err) { setDesk(null); setError(saveError(err, t)); }
  }, [fairId, t]);
  useEffect(() => { void load(); }, [load]);

  if (desk === undefined) return <p>{t("불러오는 중…", "Loading…")}</p>;
  if (desk === null) return <section className="support-block"><h1>{t("이 페어의 운영 화면을 열 수 없어요.", "You can't open this fair desk.")}</h1><p>{t("운영위원회 명단에 있는 계정으로 로그인했는지 확인해 주세요. 운영위원은 인증된 이메일로 로그인해야 해요.", "Check that you signed in with an account on the committee list. Committee members need a verified email.")}</p>{error && <p role="alert">{error}</p>}</section>;

  const owner = desk.ownerUid === user.uid;
  return <>
    <div className="dashboard-top support-top"><div>
      <h1>{desk.title.ko || desk.title.en}</h1>
      <p>{[desk.city, desk.venue, desk.startDate && `${desk.startDate}${desk.endDate ? ` – ${desk.endDate}` : ""}`].filter(Boolean).join(" · ") || t("일정과 장소는 공고 탭에서 정해요.", "Set the dates and venue in the Notice tab.")}</p>
    </div></div>
    <div className="fair-tabs" role="tablist">
      {([["notice", t("모집 공고", "Notice")], ["applications", t(`참가 신청 ${apps.length}`, `Applications ${apps.length}`)], ["exhibits", t("출품 정보", "Exhibits")], ["publish", t("출품작 페이지", "Exhibitor page")]] as [Tab, string][]).map(([id, label]) =>
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    {tab === "notice" && <NoticeTab desk={desk} owner={owner} t={t} onSaved={setDesk} />}
    {tab === "applications" && <ApplicationsTab desk={desk} apps={apps} t={t} locale={locale} reload={load} />}
    {tab === "exhibits" && <ExhibitsTab desk={desk} apps={apps} t={t} reload={load} />}
    {tab === "publish" && <PublishTab desk={desk} apps={apps} t={t} reload={load} />}
  </>;
}

function NoticeTab({ desk, owner, t, onSaved }: { desk: FairDesk; owner: boolean; t: T; onSaved: (desk: FairDesk) => void }) {
  const [draft, setDraft] = useState(desk);
  const [staffText, setStaffText] = useState(desk.staffEmails.join("\n"));
  const [busy, setBusy] = useState(false), [messages, setMessages] = useState<string[]>([]), [saved, setSaved] = useState(false);
  const set = <K extends keyof FairDesk>(key: K, value: FairDesk[K]) => { setDraft(current => ({ ...current, [key]: value })); setSaved(false); };
  const setBooth = (index: number, key: "name" | "size" | "fee", value: string) => set("boothTypes", draft.boothTypes.map((item, i) => i === index ? { ...item, [key]: value } : item));
  return <form className="support-block" onSubmit={async event => {
    event.preventDefault();
    if (!db || busy) return;
    const next = { ...draft, staffEmails: owner ? cleanEmails(staffText) : desk.staffEmails };
    const problems = deskProblems(next);
    if (problems.length) { setMessages(problemMessages(problems, t)); return; }
    setBusy(true); setMessages([]);
    try { await fairStore(db).saveDesk(next); onSaved(next); setDraft(next); setSaved(true); }
    catch (err) { setMessages([saveError(err, t)]); }
    finally { setBusy(false); }
  }}>
    <h2>{t("모집 공고", "Recruiting notice")}</h2>
    <p className="support-metadata">{t("공개하면 아래 주소로 갤러리에게 보낼 수 있는 모집 페이지가 열려요.", "When public, galleries can read the notice and apply at this address.")} <Link className="text-link" href={`/fairs/${desk.id}`}>uau.unframe.kr/fairs/{desk.id}</Link></p>
    <div className="support-columns">
      <label>{t("페어 이름 (국문)", "Name (Korean)")}<input value={draft.title.ko} maxLength={80} onChange={e => set("title", { ...draft.title, ko: e.target.value })} /></label>
      <label>{t("페어 이름 (영문)", "Name (English)")}<input value={draft.title.en} maxLength={80} onChange={e => set("title", { ...draft.title, en: e.target.value })} /></label>
      <label>{t("도시", "City")}<input value={draft.city} maxLength={80} onChange={e => set("city", e.target.value)} /></label>
      <label>{t("장소", "Venue")}<input value={draft.venue} maxLength={120} onChange={e => set("venue", e.target.value)} /></label>
      <label>{t("시작일", "Opens")}<input type="date" value={draft.startDate} onChange={e => set("startDate", e.target.value)} /></label>
      <label>{t("종료일", "Closes")}<input type="date" value={draft.endDate} onChange={e => set("endDate", e.target.value)} /></label>
      <label>{t("신청 마감일 (이날 밤 12시까지)", "Last day to apply (until midnight KST)")}<input type="date" value={draft.applyCloses} onChange={e => set("applyCloses", e.target.value)} /></label>
      <label>{t("문의 이메일", "Contact email")}<input type="email" value={draft.contactEmail} maxLength={120} onChange={e => set("contactEmail", e.target.value)} /></label>
    </div>
    <label>{t("공고 본문 (국문)", "Notice (Korean)")}<textarea rows={6} value={draft.notice.ko} maxLength={fairLimits.notice} onChange={e => set("notice", { ...draft.notice, ko: e.target.value })} /></label>
    <label>{t("공고 본문 (영문)", "Notice (English)")}<textarea rows={6} value={draft.notice.en} maxLength={fairLimits.notice} onChange={e => set("notice", { ...draft.notice, en: e.target.value })} /></label>
    <label>{t("참가 규정 링크 (선택)", "Exhibitor rules link (optional)")}<input value={draft.rulesUrl} placeholder="https://" maxLength={300} onChange={e => set("rulesUrl", e.target.value)} /></label>
    <fieldset className="fair-card"><legend>{t("부스 타입", "Booth types")}</legend>
      {draft.boothTypes.map((booth, index) => <div key={booth.id} className="support-columns">
        <label>{t("이름", "Name")}<input value={booth.name} maxLength={40} onChange={e => setBooth(index, "name", e.target.value)} /></label>
        <label>{t("규격", "Size")}<input value={booth.size} maxLength={60} placeholder="4m × 5m" onChange={e => setBooth(index, "size", e.target.value)} /></label>
        <label>{t("참가비 (안내용)", "Fee (shown only)")}<input value={booth.fee} maxLength={60} placeholder={t("2,750,000원 (부가세 별도)", "KRW 2,750,000 + VAT")} onChange={e => setBooth(index, "fee", e.target.value)} /></label>
        {draft.boothTypes.length > 1 && <button type="button" className="button button-quiet" onClick={() => set("boothTypes", draft.boothTypes.filter((_, i) => i !== index))}>{t("이 부스 타입 빼기", "Remove")}</button>}
      </div>)}
      {draft.boothTypes.length < fairLimits.boothTypes && <button type="button" className="button button-quiet" onClick={() => set("boothTypes", [...draft.boothTypes, { id: newLocalId(), name: "", size: "", fee: "" }])}>{t("부스 타입 더하기", "Add booth type")}</button>}
      <p className="support-metadata">{t("참가비는 운영위원회 계좌로 직접 받아요. U.A.U에서는 입금 여부만 표시해요.", "Fees go straight to the committee's account. U.A.U only records whether a gallery has paid.")}</p>
    </fieldset>
    {owner ? <label>{t("함께 운영하는 위원 이메일 (최대 5명, 줄마다 하나)", "Other committee members' emails (up to 5, one per line)")}<textarea rows={3} value={staffText} onChange={e => { setStaffText(e.target.value); setSaved(false); }} />
      <span className="support-metadata">{t("이 이메일로 로그인한 사람은 신청서를 보고 상태를 바꿀 수 있어요. 위원 명단은 만든 분만 바꿀 수 있어요.", "People who sign in with these emails can see applications and change their status. Only the desk's creator changes this list.")}</span></label>
      : <p className="support-metadata">{t("위원 명단은 페어 공간을 만든 분이 관리해요.", "The desk's creator manages the committee list.")}</p>}
    <label><span><input type="checkbox" checked={draft.published} onChange={e => set("published", e.target.checked)} /> {t("모집 페이지 공개", "Recruiting page is public")}</span></label>
    <label><span><input type="checkbox" checked={draft.applicationsOpen} onChange={e => set("applicationsOpen", e.target.checked)} /> {t("참가 신청 받기", "Accept applications")}</span></label>
    {messages.map(message => <p key={message} role="alert">{message}</p>)}
    {saved && <p role="status">{t("저장했어요.", "Saved.")}</p>}
    <button className="button button-blue" type="submit" disabled={busy}>{busy ? t("저장 중…", "Saving…") : t("공고 저장", "Save notice")}</button>
  </form>;
}

function ApplicationsTab({ desk, apps, t, locale, reload }: { desk: FairDesk; apps: FairApplication[]; t: T; locale: "ko" | "en"; reload: () => Promise<void> }) {
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const shown = apps.filter(app => filter === "all" || app.status === filter).sort((a, b) => a.gallery.nameKo.localeCompare(b.gallery.nameKo, "ko"));
  const count = (status: ApplicationStatus) => apps.filter(app => app.status === status).length;
  return <section className="support-block">
    <div className="fair-counts">
      <div><strong>{apps.length}</strong><span>{t("전체 신청", "Applications")}</span></div>
      <div><strong>{count("confirmed")}</strong><span>{t("참가 확정", "Confirmed")}</span></div>
      <div><strong>{apps.filter(app => app.status === "confirmed" && app.paymentStatus === "paid").length}</strong><span>{t("확정 중 입금 확인", "Confirmed and paid")}</span></div>
      <div><strong>{count("received") + count("reviewing")}</strong><span>{t("검토 남음", "To review")}</span></div>
    </div>
    <div className="support-actions">
      <label>{t("보기", "Show")}<select value={filter} onChange={e => setFilter(e.target.value as ApplicationStatus | "all")}>
        <option value="all">{t("전체", "All")}</option>{applicationStatuses.map(status => <option key={status} value={status}>{statusLabel(status, t)}</option>)}</select></label>
      <button type="button" className="button button-quiet" disabled={!apps.length} onClick={() => downloadText(`${desk.id}-applications.csv`, applicationsCsv(apps, desk))}>{t("신청 목록 엑셀(CSV) 받기", "Download applications (CSV)")}</button>
    </div>
    {shown.length === 0 ? <p className="support-metadata">{apps.length ? t("이 상태의 신청이 없어요.", "No applications with this status.") : t("아직 들어온 신청이 없어요. 모집 공고를 공개하고 신청 받기를 켜면 갤러리가 신청할 수 있어요.", "No applications yet. Make the notice public and accept applications to start.")}</p>
      : <div className="fair-table-wrap"><table className="fair-table">
        <thead><tr><th>{t("갤러리", "Gallery")}</th><th>{t("부스 타입", "Booth type")}</th><th>{t("상태", "Status")}</th><th>{t("입금", "Payment")}</th><th>{t("부스 번호", "Booth no.")}</th><th></th></tr></thead>
        <tbody>{shown.map(app => <ApplicationRow key={app.uid} desk={desk} app={app} t={t} locale={locale} reload={reload} />)}</tbody>
      </table></div>}
  </section>;
}

function ApplicationRow({ desk, app, t, locale, reload }: { desk: FairDesk; app: FairApplication; t: T; locale: "ko" | "en"; reload: () => Promise<void> }) {
  const [status, setStatus] = useState(app.status), [payment, setPayment] = useState(app.paymentStatus), [booth, setBooth] = useState(app.boothNumber);
  const [open, setOpen] = useState(false), [note, setNote] = useState<string>(), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const changed = status !== app.status || payment !== app.paymentStatus || booth !== app.boothNumber;
  const boothType = desk.boothTypes.find(type => type.id === app.boothTypeId);
  useEffect(() => { if (open && note === undefined && db) void fairStore(db).note(desk.id, app.uid).then(setNote).catch(() => setNote("")); }, [open, note, desk.id, app.uid]);
  const mail = confirmationMail(desk, { ...app, boothNumber: booth }, locale);
  return <>
    <tr>
      <td><strong>{app.gallery.nameKo}</strong><br />{app.gallery.nameEn}<br /><span className="support-metadata">{app.gallery.contactName} · {app.gallery.contactEmail}</span></td>
      <td>{boothType?.name || app.boothTypeId}</td>
      <td><select value={status} onChange={e => setStatus(e.target.value as ApplicationStatus)} aria-label={t("상태", "Status")}>{applicationStatuses.map(item => <option key={item} value={item}>{statusLabel(item, t)}</option>)}</select></td>
      <td><select value={payment} onChange={e => setPayment(e.target.value as PaymentStatus)} aria-label={t("입금", "Payment")}>{paymentStatuses.map(item => <option key={item} value={item}>{paymentLabel(item, t)}</option>)}</select></td>
      <td><input value={booth} maxLength={20} onChange={e => setBooth(e.target.value)} aria-label={t("부스 번호", "Booth number")} /></td>
      <td><div className="fair-row-actions">
        <button type="button" className="button button-blue" disabled={!changed || busy} onClick={async () => {
          if (!db) return;
          setBusy(true); setMessage("");
          try { await fairStore(db).decide(app, { status, paymentStatus: payment, boothNumber: booth.trim() }); await reload(); setMessage(t("저장했어요.", "Saved.")); }
          catch (err) { setMessage(saveError(err, t)); }
          finally { setBusy(false); }
        }}>{t("저장", "Save")}</button>
        <button type="button" className="button button-quiet" onClick={() => setOpen(!open)}>{open ? t("접기", "Hide") : t("자세히", "Details")}</button>
        {app.status === "confirmed" && app.gallery.contactEmail && <a className="button button-quiet" href={mailtoLink(mail)}>{t("확정 메일 쓰기", "Write confirmation")}</a>}
      </div>{message && <p role="status" className="support-metadata">{message}</p>}</td>
    </tr>
    {open && <tr><td colSpan={6}>
      <div className="support-columns">
        <div><p className="support-metadata">{t("갤러리 정보", "Gallery")}</p>
          <p>{[app.gallery.city, app.gallery.address].filter(Boolean).join(" · ")}</p>
          {app.gallery.website && <p><a className="text-link" href={app.gallery.website} target="_blank" rel="noreferrer">{app.gallery.website}</a></p>}
          {app.gallery.instagram && <p>Instagram {app.gallery.instagram}</p>}
          {app.gallery.contactPhone && <p>{app.gallery.contactPhone}</p>}</div>
        <div><p className="support-metadata">{t("참가 이력", "Fair history")}</p><p className="support-answer">{app.history || "—"}</p>
          <p className="support-metadata">{t("운영위원회에 남긴 말", "Message")}</p><p className="support-answer">{app.message || "—"}</p></div>
      </div>
      <label>{t("심사 메모 (운영위원만 봐요)", "Review note (committee only)")}<textarea rows={2} maxLength={1000} value={note ?? ""} onChange={e => setNote(e.target.value)} /></label>
      <button type="button" className="button button-quiet" onClick={async () => { if (!db) return; try { await fairStore(db).saveNote(desk.id, app.uid, note ?? ""); setMessage(t("메모를 저장했어요.", "Note saved.")); } catch (err) { setMessage(saveError(err, t)); } }}>{t("메모 저장", "Save note")}</button>
      {app.status === "confirmed" && <p className="support-metadata">{t("'확정 메일 쓰기'는 메일 앱에 안내문을 채워 열어 줘요. 보내기 전에 내용을 확인해 주세요.", "'Write confirmation' opens your mail app with a draft. Check it before sending.")}</p>}
    </td></tr>}
  </>;
}

function ExhibitsTab({ desk, apps, t, reload }: { desk: FairDesk; apps: FairApplication[]; t: T; reload: () => Promise<void> }) {
  const confirmed = apps.filter(app => app.status === "confirmed").sort((a, b) => a.boothNumber.localeCompare(b.boothNumber, undefined, { numeric: true }));
  const submitted = confirmed.filter(app => app.exhibitStatus === "submitted").length;
  return <section className="support-block">
    <h2>{t("출품 작가·작품 정보", "Artists and works")}</h2>
    <p>{t(`확정된 ${confirmed.length}곳 중 ${submitted}곳이 출품 정보를 제출했어요.`, `${submitted} of ${confirmed.length} confirmed galleries have submitted their works.`)}</p>
    <p className="support-metadata">{t("갤러리가 부스 페이지에서 작가와 작품을 국문·영문으로 직접 입력해요. 이미지 주소와 추천 파일명이 엑셀에 함께 들어가요.", "Galleries enter artists and works in Korean and English on their booth page. The spreadsheet includes each image link and a suggested file name.")}</p>
    <button type="button" className="button button-quiet" disabled={!confirmed.some(app => app.works.length)} onClick={() => downloadText(`${desk.id}-works.csv`, worksCsv(confirmed))}>{t("작품 목록 엑셀(CSV) 받기", "Download works (CSV)")}</button>
    {confirmed.length === 0 ? <p className="support-metadata">{t("참가 확정된 갤러리가 아직 없어요.", "No confirmed galleries yet.")}</p>
      : confirmed.map(app => <ExhibitRecord key={app.uid} app={app} t={t} reload={reload} />)}
  </section>;
}

function ExhibitRecord({ app, t, reload }: { app: FairApplication; t: T; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(app.revisionNote), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const problems = exhibitProblems(app);
  return <article className="support-record">
    <p className="support-metadata">{app.boothNumber ? `${t("부스", "Booth")} ${app.boothNumber} · ` : ""}<span className={`fair-status${app.exhibitStatus === "revision" ? " is-warn" : ""}`}>{exhibitLabel(app.exhibitStatus, t)}</span> · {t(`작가 ${app.artists.length}명 · 작품 ${app.works.length}점`, `${app.artists.length} artists · ${app.works.length} works`)}</p>
    <h3>{app.gallery.nameKo} / {app.gallery.nameEn}</h3>
    {app.exhibitStatus === "submitted" && problems.length > 0 && <p className="support-metadata">{problemMessages(problems, t).join(" ")}</p>}
    <div className="support-actions">
      <button type="button" className="button button-quiet" onClick={() => setOpen(!open)}>{open ? t("작품 접기", "Hide works") : t("작품 보기", "Show works")}</button>
    </div>
    {open && <div className="fair-works">{app.works.map(work => {
      const artist = app.artists.find(item => item.id === work.artistId);
      return <figure key={work.id} className="fair-work">{work.imageUrl && <img src={work.imageUrl} alt="" loading="lazy" />}
        <figcaption><strong>{artist?.nameKo} {artist?.nameEn}</strong><span>{work.titleKo} / {work.titleEn}{work.year && `, ${work.year}`}</span><span>{[work.mediumKo, work.mediumEn].filter(Boolean).join(" / ")}</span><span>{workSize(work)}</span><span>{priceDisplayLabel(work.priceDisplay, t)}{work.priceDisplay === "price" && ` · ${work.currency} ${work.price}`}</span></figcaption></figure>;
    })}</div>}
    {app.exhibitStatus !== "none" && <>
      <label>{t("수정 요청 내용 (갤러리에게 보여요)", "What to change (the gallery sees this)")}<textarea rows={2} maxLength={fairLimits.revisionNote} value={note} onChange={e => setNote(e.target.value)} /></label>
      <button type="button" className="button button-quiet" disabled={busy || !note.trim()} onClick={async () => {
        if (!db) return;
        setBusy(true); setMessage("");
        try { await fairStore(db).decide(app, { exhibitStatus: "revision", revisionNote: note.trim() }); await reload(); setMessage(t("수정을 요청했어요. 갤러리 화면에 표시돼요.", "Changes requested. The gallery sees this on its booth page.")); }
        catch (err) { setMessage(saveError(err, t)); }
        finally { setBusy(false); }
      }}>{t("수정 요청하기", "Request changes")}</button>
    </>}
    {message && <p role="status">{message}</p>}
  </article>;
}

function PublishTab({ desk, apps, t, reload }: { desk: FairDesk; apps: FairApplication[]; t: T; reload: () => Promise<void> }) {
  const ready = useMemo(() => apps.filter(readyToPublish), [apps]);
  const waiting = apps.filter(app => app.status === "confirmed" && app.exhibitStatus !== "submitted");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const run = async (publish: boolean) => {
    if (!db) return;
    setBusy(true); setMessage("");
    try {
      if (publish) { const count = await fairStore(db).publish(desk, apps); setMessage(t(`${count}개 부스를 출품작 페이지에 올렸어요.`, `${count} booths are on the exhibitor page.`)); }
      else { await fairStore(db).unpublish(desk); setMessage(t("출품작 페이지를 비공개로 바꿨어요.", "The exhibitor page is now hidden.")); }
      await reload();
    } catch (err) { setMessage(saveError(err, t)); }
    finally { setBusy(false); }
  };
  return <section className="support-block">
    <h2>{t("출품작 페이지", "Exhibitor page")}</h2>
    <p>{desk.exhibitorsPublished ? t("지금 공개 중이에요.", "It's public now.") : t("아직 공개 전이에요.", "Not public yet.")} <Link className="text-link" href={`/fairs/${desk.id}`}>uau.unframe.kr/fairs/{desk.id}</Link></p>
    <p>{t(`출품 정보를 제출한 확정 부스 ${ready.length}곳이 올라가요.`, `${ready.length} confirmed booths with submitted works will appear.`)}{waiting.length > 0 && t(` 아직 제출하지 않은 ${waiting.length}곳은 빠져요.`, ` ${waiting.length} booths that haven't submitted are left out.`)}</p>
    <p className="support-metadata">{t("가격은 갤러리가 '가격 표시'를 고른 작품만 보여요. 갤러리가 내용을 고친 뒤에는 다시 올리기를 눌러야 페이지에 반영돼요. 공식 홈페이지에는 이 주소를 링크로 걸면 돼요.", "Prices appear only where the gallery chose to show them. After galleries change their works, press Update again. Link this address from the fair's own website.")}</p>
    {!desk.published && <p className="support-metadata">{t("모집 페이지가 비공개면 출품작 페이지도 보이지 않아요. 모집 공고 탭에서 '모집 페이지 공개'를 켜 주세요.", "The exhibitor page only shows while the fair page is public. Turn on 'Recruiting page is public' in the Notice tab.")}</p>}
    <div className="support-actions">
      <button type="button" className="button button-blue" disabled={busy || ready.length === 0} onClick={() => void run(true)}>{desk.exhibitorsPublished ? t("출품작 페이지 다시 올리기", "Update exhibitor page") : t("출품작 페이지 공개하기", "Publish exhibitor page")}</button>
      {desk.exhibitorsPublished && <button type="button" className="button button-quiet" disabled={busy} onClick={() => void run(false)}>{t("비공개로 바꾸기", "Hide page")}</button>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}
