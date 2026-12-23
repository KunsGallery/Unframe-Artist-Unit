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
  applicationStatuses, applicationsCsv, cleanEmails, confirmationMail, deadlineDone, deskProblems, exhibitProblems, fairLimits, mailtoLink, mailtoWithBcc, mapGaps, missingFor,
  newLocalId, paymentStatuses, readyToPublish, reminderMail, worksCsv, workSize, type ApplicationStatus, type BoothSpot, type FairApplication, type FairDesk, type FairNotice, type PaymentStatus,
} from "../../../fair-desk/model";
import { BoothMap, boothKey, type BoothLabel } from "../../../fair-desk/booth-map";
import { R2ImageUploader } from "../../../components/r2-image-uploader";
import { fairStore } from "../../../fair-desk/store";
import { downloadText, exhibitLabel, paymentLabel, priceDisplayLabel, problemMessages, saveError, statusLabel, type T } from "../../../fair-desk/labels";

type Tab = "notice" | "applications" | "exhibits" | "deadlines" | "map" | "publish";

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
      {([["notice", t("모집 공고", "Notice")], ["applications", t(`참가 신청 ${apps.length}`, `Applications ${apps.length}`)], ["exhibits", t("출품 정보", "Exhibits")], ["deadlines", t("공지·마감", "Notices & deadlines")], ["map", t("배치도·반입출", "Floor plan & move-in")], ["publish", t("출품작 페이지", "Exhibitor page")]] as [Tab, string][]).map(([id, label]) =>
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    {tab === "notice" && <NoticeTab desk={desk} owner={owner} t={t} onSaved={setDesk} />}
    {tab === "applications" && <ApplicationsTab desk={desk} apps={apps} t={t} locale={locale} reload={load} />}
    {tab === "exhibits" && <ExhibitsTab desk={desk} apps={apps} t={t} reload={load} />}
    {tab === "deadlines" && <DeadlinesTab desk={desk} apps={apps} t={t} onSaved={setDesk} />}
    {tab === "map" && <MapTab desk={desk} apps={apps} t={t} onSaved={setDesk} reload={load} />}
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
        <thead><tr><th>{t("갤러리", "Gallery")}</th><th>{t("부스 타입", "Booth type")}</th><th>{t("상태", "Status")}</th><th>{t("입금", "Payment")}</th><th>{t("부스 번호 · 반입 시간", "Booth no. · Move-in")}</th><th></th></tr></thead>
        <tbody>{shown.map(app => <ApplicationRow key={app.uid} desk={desk} app={app} t={t} locale={locale} reload={reload} />)}</tbody>
      </table></div>}
  </section>;
}

function ApplicationRow({ desk, app, t, locale, reload }: { desk: FairDesk; app: FairApplication; t: T; locale: "ko" | "en"; reload: () => Promise<void> }) {
  const [status, setStatus] = useState(app.status), [payment, setPayment] = useState(app.paymentStatus), [booth, setBooth] = useState(app.boothNumber), [slot, setSlot] = useState(app.loadInSlot);
  const [open, setOpen] = useState(false), [note, setNote] = useState<string>(), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const changed = status !== app.status || payment !== app.paymentStatus || booth !== app.boothNumber || slot !== app.loadInSlot;
  const boothType = desk.boothTypes.find(type => type.id === app.boothTypeId);
  useEffect(() => { if (open && note === undefined && db) void fairStore(db).note(desk.id, app.uid).then(setNote).catch(() => setNote("")); }, [open, note, desk.id, app.uid]);
  const mail = confirmationMail(desk, { ...app, boothNumber: booth }, locale);
  return <>
    <tr>
      <td><strong>{app.gallery.nameKo}</strong><br />{app.gallery.nameEn}<br /><span className="support-metadata">{app.gallery.contactName} · {app.gallery.contactEmail}</span></td>
      <td>{boothType?.name || app.boothTypeId}</td>
      <td><select value={status} onChange={e => setStatus(e.target.value as ApplicationStatus)} aria-label={t("상태", "Status")}>{applicationStatuses.map(item => <option key={item} value={item}>{statusLabel(item, t)}</option>)}</select></td>
      <td><select value={payment} onChange={e => setPayment(e.target.value as PaymentStatus)} aria-label={t("입금", "Payment")}>{paymentStatuses.map(item => <option key={item} value={item}>{paymentLabel(item, t)}</option>)}</select></td>
      <td><input value={booth} maxLength={20} onChange={e => setBooth(e.target.value)} aria-label={t("부스 번호", "Booth number")} />
        <input value={slot} maxLength={80} placeholder={t("반입 시간", "Move-in time")} onChange={e => setSlot(e.target.value)} aria-label={t("반입 시간", "Move-in time")} style={{ marginTop: 6 }} /></td>
      <td><div className="fair-row-actions">
        <button type="button" className="button button-blue" disabled={!changed || busy} onClick={async () => {
          if (!db) return;
          setBusy(true); setMessage("");
          try { await fairStore(db).decide(app, { status, paymentStatus: payment, boothNumber: booth.trim(), loadInSlot: slot.trim() }); await reload(); setMessage(t("저장했어요.", "Saved.")); }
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
    <p className="support-metadata">{t("QR로 들어온 문의와 갤러리의 판매·예약 기록은 각 갤러리만 봐요. 운영위원회 화면에는 나오지 않아요. 갤러리가 '판매 완료'를 공개 페이지에 반영하면 다시 올리기를 눌러도 그 표시는 유지돼요.", "QR inquiries and each gallery's sale records are visible to that gallery only, not on this desk. When a gallery marks works sold on the public page, updating the page keeps those marks.")}</p>
    {!desk.published && <p className="support-metadata">{t("모집 페이지가 비공개면 출품작 페이지도 보이지 않아요. 모집 공고 탭에서 '모집 페이지 공개'를 켜 주세요.", "The exhibitor page only shows while the fair page is public. Turn on 'Recruiting page is public' in the Notice tab.")}</p>}
    <div className="support-actions">
      <button type="button" className="button button-blue" disabled={busy || ready.length === 0} onClick={() => void run(true)}>{desk.exhibitorsPublished ? t("출품작 페이지 다시 올리기", "Update exhibitor page") : t("출품작 페이지 공개하기", "Publish exhibitor page")}</button>
      {desk.exhibitorsPublished && <button type="button" className="button button-quiet" disabled={busy} onClick={() => void run(false)}>{t("비공개로 바꾸기", "Hide page")}</button>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}

function DeadlinesTab({ desk, apps, t, onSaved }: { desk: FairDesk; apps: FairApplication[]; t: T; onSaved: (desk: FairDesk) => void }) {
  const [deadlines, setDeadlines] = useState(desk.deadlines);
  const [notices, setNotices] = useState<FairNotice[]>();
  const [title, setTitle] = useState(""), [body, setBody] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const loadNotices = useCallback(async () => { if (db) setNotices(await fairStore(db).notices(desk.id).catch(() => [])); }, [desk.id]);
  useEffect(() => { void loadNotices(); }, [loadNotices]);
  const confirmed = apps.filter(app => app.status === "confirmed");
  const setDeadline = (id: string, key: "label" | "due", value: string) => setDeadlines(list => list.map(item => item.id === id ? { ...item, [key]: value } : item));
  return <>
    <section className="support-block">
      <h2>{t("출품사 공지", "Notices to exhibitors")}</h2>
      <p className="support-metadata">{t("참가 확정 갤러리의 부스 페이지에만 보여요. 메일로도 알리려면 아래 마감 안내처럼 메일 앱에서 함께 보내 주세요.", "Shown only on confirmed galleries' booth pages. To email them too, send from your mail app.")}</p>
      <form className="support-form" onSubmit={async event => {
        event.preventDefault();
        if (!db || busy || !title.trim()) return;
        setBusy(true); setMessage("");
        try { await fairStore(db).postNotice(desk.id, title.trim(), body.trim()); setTitle(""); setBody(""); await loadNotices(); setMessage(t("공지를 올렸어요.", "Notice posted.")); }
        catch (err) { setMessage(saveError(err, t)); }
        finally { setBusy(false); }
      }}>
        <label>{t("제목", "Title")}<input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} required /></label>
        <label>{t("내용", "Message")}<textarea rows={4} value={body} maxLength={fairLimits.noticeBody} onChange={e => setBody(e.target.value)} /></label>
        <button className="button button-blue" type="submit" disabled={busy || !title.trim()}>{t("공지 올리기", "Post notice")}</button>
        {confirmed.length > 0 && <a className="text-link" href={mailtoWithBcc({ to: desk.contactEmail, bcc: confirmed.map(app => app.gallery.contactEmail).filter(Boolean).join(","), subject: `[${desk.title.ko || desk.title.en}] ${title}`, body })}>{t(`확정 갤러리 ${confirmed.length}곳에 같은 내용 메일 쓰기 (숨은참조)`, `Email this to ${confirmed.length} confirmed galleries (Bcc)`)}</a>}
      </form>
      {message && <p role="status">{message}</p>}
      {notices?.map(notice => <article key={notice.id} className="support-record">
        <p className="support-metadata">{notice.createdAt ? notice.createdAt.slice(0, 10) : ""}</p>
        <h3>{notice.title}</h3>{notice.body && <p>{notice.body}</p>}
        <button type="button" className="button button-quiet" onClick={async () => { if (!db || !window.confirm(t("이 공지를 지울까요?", "Delete this notice?"))) return; await fairStore(db).deleteNotice(notice.id).catch(() => undefined); await loadNotices(); }}>{t("공지 지우기", "Delete")}</button>
      </article>)}
    </section>
    <section className="support-block">
      <h2>{t("마감 관리", "Deadlines")}</h2>
      <p className="support-metadata">{t("'작품 정보 제출'은 갤러리가 제출하면 자동으로 완료돼요. 다른 항목은 갤러리가 부스 페이지에서 완료를 눌러요.", "'Works' is done when a gallery submits its works. Galleries mark the others done on their booth page.")}</p>
      {deadlines.map(item => {
        const missing = missingFor(apps, item);
        return <div key={item.id} className="fair-card">
          <div className="support-columns">
            <label>{t("항목", "Item")}<input value={item.label} maxLength={80} onChange={e => setDeadline(item.id, "label", e.target.value)} /></label>
            <label>{t("마감일", "Due")}<input type="date" value={item.due} onChange={e => setDeadline(item.id, "due", e.target.value)} /></label>
          </div>
          <p>{t(`확정 ${confirmed.length}곳 중 ${confirmed.length - missing.length}곳 완료`, `${confirmed.length - missing.length} of ${confirmed.length} confirmed galleries done`)}{missing.length > 0 && ` · ${t("남은 곳", "Waiting")}: ${missing.map(app => app.gallery.nameKo || app.gallery.nameEn).join(", ")}`}</p>
          <div className="support-actions">
            {missing.length > 0 && <a className="button button-quiet" href={mailtoWithBcc(reminderMail(desk, item, missing))}>{t(`남은 ${missing.length}곳에 안내 메일 쓰기`, `Email the ${missing.length} galleries left`)}</a>}
            {item.kind === "custom" && <button type="button" className="button button-quiet" onClick={() => setDeadlines(list => list.filter(entry => entry.id !== item.id))}>{t("이 항목 빼기", "Remove")}</button>}
          </div>
        </div>;
      })}
      <div className="support-actions">
        {deadlines.length < fairLimits.deadlines && <button type="button" className="button button-quiet" onClick={() => setDeadlines(list => [...list, { id: newLocalId(), kind: "custom", label: "", due: "" }])}>{t("마감 항목 더하기", "Add a deadline")}</button>}
        <button type="button" className="button button-blue" disabled={busy} onClick={async () => {
          if (!db) return;
          const next = { ...desk, deadlines };
          const problems = deskProblems(next);
          if (problems.length) { setMessage(problemMessages(problems, t).join(" ")); return; }
          setBusy(true); setMessage("");
          try { await fairStore(db).saveDesk(next); onSaved(next); setMessage(t("마감 항목을 저장했어요.", "Deadlines saved.")); }
          catch (err) { setMessage(saveError(err, t)); }
          finally { setBusy(false); }
        }}>{t("마감 항목 저장", "Save deadlines")}</button>
      </div>
      <p className="support-metadata">{t("메일은 운영위 메일 앱에서 숨은참조로 채워져 열려요. 보내기 전에 받는 사람과 내용을 확인해 주세요.", "Mail opens in your app with galleries in Bcc. Check recipients and text before sending.")}</p>
      {confirmed.length > 0 && <details><summary>{t("갤러리별 완료 현황", "Status by gallery")}</summary>
        <div className="fair-table-wrap"><table className="fair-table"><thead><tr><th>{t("갤러리", "Gallery")}</th>{deadlines.map(item => <th key={item.id}>{item.label}{item.due && <><br />{item.due}</>}</th>)}</tr></thead>
          <tbody>{confirmed.map(app => <tr key={app.uid}><td>{app.gallery.nameKo}</td>{deadlines.map(item => <td key={item.id}>{deadlineDone(app, item) ? t("완료", "Done") : "—"}</td>)}</tr>)}</tbody></table></div>
      </details>}
    </section>
  </>;
}

function MapTab({ desk, apps, t, onSaved, reload }: { desk: FairDesk; apps: FairApplication[]; t: T; onSaved: (desk: FairDesk) => void; reload: () => Promise<void> }) {
  const [plan, setPlan] = useState(desk.floorPlan);
  const [booths, setBooths] = useState(desk.booths);
  const [schedule, setSchedule] = useState(desk.schedule);
  const [selected, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const confirmed = apps.filter(app => app.status === "confirmed");
  const labels: Record<string, BoothLabel> = Object.fromEntries(confirmed.filter(app => app.boothNumber).map(app => [boothKey(app.boothNumber), { title: app.gallery.nameKo || app.gallery.nameEn }]));
  const spot = booths.find(item => item.id === selected);
  const gaps = mapGaps({ booths }, apps);
  const setSpot = (patch: Partial<BoothSpot>) => setBooths(list => list.map(item => item.id === selected ? { ...item, ...patch } : item));
  const save = async () => {
    if (!db) return;
    const next = { ...desk, floorPlan: plan, booths: booths.map(item => ({ ...item, number: item.number.trim() })), schedule };
    const problems = deskProblems(next);
    if (problems.length) { setMessage(problemMessages(problems, t).join(" ")); return; }
    setBusy(true); setMessage("");
    try { await fairStore(db).saveDesk(next); onSaved(next); setMessage(t("배치도와 일정을 저장했어요.", "Floor plan and schedule saved.")); await reload(); }
    catch (err) { setMessage(saveError(err, t)); }
    finally { setBusy(false); }
  };
  return <>
    <section className="support-block">
      <h2>{t("부스 배치도", "Floor plan")}</h2>
      <p className="support-metadata">{t("도면 이미지를 올리고, '부스 추가'를 켠 뒤 도면을 누르면 부스가 생겨요. 부스는 끌어서 옮겨요. 부스 번호가 신청 목록의 부스 번호와 같으면 갤러리 이름이 붙어요.", "Upload the plan, turn on 'Add booths' and tap the plan to add a booth. Drag booths to move them. A booth shows a gallery when its number matches the booth number in Applications.")}</p>
      <R2ImageUploader value={plan.imageUrl} assetType="cover" entityId={`fair-${desk.id}`} label={t("도면 이미지", "Plan image")} description={t("JPG·PNG. 가로로 긴 도면이 보기 좋아요.", "JPG or PNG. Landscape plans read best.")} onChange={url => {
        const image = new Image();
        image.onload = () => setPlan({ imageUrl: url, aspect: Math.round((image.naturalHeight / image.naturalWidth) * 1000) / 1000 || 0.62 });
        image.onerror = () => setPlan({ ...plan, imageUrl: url });
        image.src = url;
      }} />
      <div className="support-actions">
        <label><span><input type="checkbox" checked={adding} onChange={e => setAdding(e.target.checked)} /> {t("부스 추가", "Add booths")}</span></label>
        <span className="support-metadata">{t(`부스 ${booths.length}개`, `${booths.length} booths`)}</span>
      </div>
      <BoothMap plan={plan} booths={booths} labels={labels} editable addMode={adding} selectedId={selected} onSelect={item => setSelected(item.id)} onChange={setBooths} ariaLabel={t("부스 배치도 편집", "Edit floor plan")} />
      {spot && <div className="fair-map-panel">
        <div className="support-columns">
          <label>{t("부스 번호", "Booth number")}<input value={spot.number} maxLength={20} onChange={e => setSpot({ number: e.target.value })} /></label>
          <label>{t("너비 (%)", "Width (%)")}<input type="number" min={1} max={40} step={0.5} value={spot.w} onChange={e => setSpot({ w: Math.min(40, Math.max(1, Number(e.target.value) || 1)) })} /></label>
          <label>{t("높이 (%)", "Height (%)")}<input type="number" min={1} max={40} step={0.5} value={spot.h} onChange={e => setSpot({ h: Math.min(40, Math.max(1, Number(e.target.value) || 1)) })} /></label>
        </div>
        <p>{labels[boothKey(spot.number)]?.title || t("배정된 갤러리 없음", "No gallery assigned")}</p>
        <div className="support-actions">
          <button type="button" className="button button-quiet" onClick={() => { const copy = { ...spot, id: newLocalId(), number: `${spot.number}-2`, x: Math.min(100 - spot.w, spot.x + spot.w) }; setBooths(list => [...list, copy]); setSelected(copy.id); }}>{t("옆에 복제", "Duplicate beside")}</button>
          <button type="button" className="button button-quiet" onClick={() => { setBooths(list => list.filter(item => item.id !== spot.id)); setSelected(undefined); }}>{t("이 부스 지우기", "Delete booth")}</button>
        </div>
      </div>}
      {(gaps.unplaced.length > 0 || gaps.empty.length > 0) && <p className="support-metadata">
        {gaps.unplaced.length > 0 && t(`배치도에 없는 부스 번호의 확정 갤러리: ${gaps.unplaced.join(", ")}. `, `Confirmed galleries whose booth isn't on the plan: ${gaps.unplaced.join(", ")}. `)}
        {gaps.empty.length > 0 && t(`비어 있는 부스: ${gaps.empty.join(", ")}`, `Empty booths: ${gaps.empty.join(", ")}`)}
      </p>}
    </section>
    <section className="support-block">
      <h2>{t("반입·반출 일정", "Move-in and move-out")}</h2>
      <p className="support-metadata">{t("전체 일정은 확정 갤러리의 부스 페이지에 보여요. 갤러리별 반입 시간은 참가 신청 탭의 부스 번호 아래에 적어요.", "The schedule shows on confirmed galleries' booth pages. Set each gallery's move-in time under its booth number in Applications.")}</p>
      {schedule.map(item => <div key={item.id} className="support-columns">
        <label>{t("내용", "What")}<input value={item.label} maxLength={80} placeholder={t("반입", "Move-in")} onChange={e => setSchedule(list => list.map(entry => entry.id === item.id ? { ...entry, label: e.target.value } : entry))} /></label>
        <label>{t("날짜", "Date")}<input type="date" value={item.date} onChange={e => setSchedule(list => list.map(entry => entry.id === item.id ? { ...entry, date: e.target.value } : entry))} /></label>
        <label>{t("시간", "Time")}<input value={item.time} maxLength={40} placeholder="10:00–18:00" onChange={e => setSchedule(list => list.map(entry => entry.id === item.id ? { ...entry, time: e.target.value } : entry))} /></label>
        <button type="button" className="button button-quiet" onClick={() => setSchedule(list => list.filter(entry => entry.id !== item.id))}>{t("빼기", "Remove")}</button>
      </div>)}
      {schedule.length < fairLimits.schedule && <button type="button" className="button button-quiet" onClick={() => setSchedule(list => [...list, { id: newLocalId(), label: "", date: "", time: "" }])}>{t("일정 더하기", "Add a time")}</button>}
    </section>
    {message && <p role="status">{message}</p>}
    <button type="button" className="button button-blue" disabled={busy} onClick={() => void save()}>{busy ? t("저장 중…", "Saving…") : t("배치도·일정 저장", "Save plan and schedule")}</button>
  </>;
}
