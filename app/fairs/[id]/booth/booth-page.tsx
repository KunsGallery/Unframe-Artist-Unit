"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "../../../auth-provider";
import { useLanguage } from "../../../i18n-provider";
import { tx } from "../../../i18n-shared";
import { db } from "../../../firebase-client";
import { R2ImageUploader } from "../../../components/r2-image-uploader";
import {
  applicationProblems, applicationsAccepting, currencies, deadlineDone, exhibitProblems, fairLimits, formatPrice, newApplication, newLocalId, priceDisplays, saleTotals, spotFor,
  type FairApplication, type FairArtist, type FairDesk, type FairInquiry, type FairNotice, type FairWork, type GalleryInfo, type SaleEntry,
} from "../../../fair-desk/model";
import { BoothMap } from "../../../fair-desk/booth-map";
import { privacyNote } from "../../../fair-desk/privacy";
import { fairStore } from "../../../fair-desk/store";
import { exhibitLabel, paymentLabel, priceDisplayLabel, problemMessages, saveError, statusLabel, type T } from "../../../fair-desk/labels";

export function BoothPage({ fairId }: { fairId: string }) {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  return <main className="page-wrap inner-page support-layout support-public">
    <Link className="text-link" href={`/fairs/${fairId}`}>{t("← 페어 페이지", "← Fair page")}</Link>
    {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user
      ? <BoothBody key={user.uid} user={user} fairId={fairId} t={t} />
      : <section className="support-block"><h1>{t("로그인하고 신청해 주세요.", "Sign in to apply.")}</h1>
        <p>{t("갤러리 계정으로 로그인하면 신청서를 쓰고, 확정된 뒤에는 출품 작가와 작품 정보를 넣을 수 있어요. 한 번 넣은 갤러리 정보는 다른 페어에서도 다시 쓸 수 있어요.", "Sign in with your gallery account to apply. Once confirmed, you add your artists and works here. Your gallery details carry over to other fairs.")}</p>
        <Link className="button button-blue" href={`/login?intent=fair-${fairId}`}>{t("로그인하기", "Sign in")}</Link></section>}
  </main>;
}

function BoothBody({ user, fairId, t }: { user: User; fairId: string; t: T }) {
  const [desk, setDesk] = useState<FairDesk | null>();
  const [app, setApp] = useState<FairApplication | null>();
  const [previous, setPrevious] = useState<GalleryInfo>();
  const load = useCallback(async () => {
    if (!db) return;
    const store = fairStore(db);
    try {
      const found = await store.desk(fairId);
      setDesk(found);
      const mine = await store.myApplication(fairId, user.uid).catch(() => null);
      setApp(mine);
      if (!mine) {
        const others = await store.myApplications(user.uid).catch(() => []);
        const last = others.find(item => item.gallery.nameKo);
        if (last) setPrevious(last.gallery);
      }
    } catch { setDesk(null); setApp(null); }
  }, [fairId, user.uid]);
  useEffect(() => { void load(); }, [load]);

  if (desk === undefined || app === undefined) return <p>{t("불러오는 중…", "Loading…")}</p>;
  if (desk === null) return <section className="support-block"><h1>{t("공개된 페어가 아니에요.", "This fair isn't public.")}</h1></section>;
  const title = desk.title.ko || desk.title.en;

  if (!app) {
    if (!applicationsAccepting(desk)) return <section className="support-block"><h1>{title}</h1><p>{t("지금은 참가 신청을 받지 않아요.", "Applications are closed.")}</p></section>;
    return <ApplyForm desk={desk} user={user} previous={previous} t={t} onDone={load} />;
  }

  const editable = ["received", "reviewing", "waitlisted"].includes(app.status);
  return <>
    <header className="public-record-heading uau-intro"><p>{t("내 참가 신청", "My application")}</p><h1>{title}</h1></header>
    <section className="support-block">
      <p><span className={`fair-status${app.status === "declined" || app.status === "withdrawn" ? " is-warn" : ""}`}>{statusLabel(app.status, t)}</span> · {paymentLabel(app.paymentStatus, t)}{app.boothNumber && ` · ${t("부스", "Booth")} ${app.boothNumber}`}</p>
      <p className="support-metadata">{app.status === "confirmed" ? t("참가가 확정됐어요. 입금은 운영위원회 안내를 따라 주세요. 아래에서 출품 작가와 작품을 넣어 주세요.", "You're confirmed. Follow the committee's payment instructions, then add your artists and works below.")
        : editable ? t("운영위원회가 검토하고 있어요. 결과가 나오기 전까지 신청 내용을 고칠 수 있어요.", "The committee is reviewing. You can edit your application until a decision.")
        : t("이 신청은 더 이상 고칠 수 없어요.", "This application can't be changed now.")}</p>
    </section>
    {editable && <ApplyForm desk={desk} user={user} existing={app} t={t} onDone={load} />}
    {app.status === "confirmed" && <>
      <NoticesPanel desk={desk} app={app} t={t} onSaved={setApp} />
      <PlacePanel desk={desk} app={app} t={t} />
      <ExhibitEditor app={app} t={t} onSaved={setApp} />
      <SalesPanel desk={desk} app={app} t={t} />
    </>}
  </>;
}

function ApplyForm({ desk, user, existing, previous, t, onDone }: { desk: FairDesk; user: User; existing?: FairApplication; previous?: GalleryInfo; t: T; onDone: () => Promise<void> }) {
  const [draft, setDraft] = useState<FairApplication>(() => existing ?? { ...newApplication(desk.id, user.uid, previous ?? { nameKo: "", nameEn: "", city: "", address: "", website: "", instagram: "", contactName: user.displayName || "", contactEmail: user.email || "", contactPhone: "" }), boothTypeId: desk.boothTypes[0]?.id || "" });
  const [busy, setBusy] = useState(false), [messages, setMessages] = useState<string[]>([]), [saved, setSaved] = useState(false);
  const setGallery = (key: keyof GalleryInfo, value: string) => { setDraft(current => ({ ...current, gallery: { ...current.gallery, [key]: value } })); setSaved(false); };
  const field = (key: keyof GalleryInfo, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <label>{label}<input value={draft.gallery[key]} maxLength={key === "address" || key === "website" ? 200 : 80} onChange={e => setGallery(key, e.target.value)} {...props} /></label>;
  return <form className="support-block" onSubmit={async event => {
    event.preventDefault();
    if (!db || busy) return;
    const clean = { ...draft, gallery: Object.fromEntries(Object.entries(draft.gallery).map(([key, value]) => [key, value.trim()])) as GalleryInfo };
    const problems = applicationProblems(clean, desk);
    if (problems.length) { setMessages(problemMessages(problems, t)); return; }
    setBusy(true); setMessages([]);
    try {
      const store = fairStore(db);
      if (existing) await store.saveDetails(clean); else await store.apply(clean);
      setSaved(true); await onDone();
    } catch (err) { setMessages([saveError(err, t)]); }
    finally { setBusy(false); }
  }}>
    <h2>{existing ? t("신청 내용", "Application") : t(`${desk.title.ko || desk.title.en} 참가 신청`, `Apply to ${desk.title.en || desk.title.ko}`)}</h2>
    {!existing && previous && <p className="support-metadata">{t("다른 페어에 냈던 갤러리 정보를 채워 뒀어요. 바뀐 내용만 고쳐 주세요.", "We filled in the gallery details from your last fair application. Change anything that's new.")}</p>}
    <div className="support-columns">
      {field("nameKo", t("갤러리 이름 (국문)", "Gallery name (Korean)"), { required: true })}
      {field("nameEn", t("갤러리 이름 (영문)", "Gallery name (English)"), { required: true })}
      {field("city", t("도시", "City"))}
      {field("address", t("주소", "Address"))}
      {field("website", t("웹사이트", "Website"), { placeholder: "https://" })}
      {field("instagram", t("인스타그램", "Instagram"), { placeholder: "@" })}
      {field("contactName", t("담당자 이름", "Contact name"), { required: true })}
      {field("contactEmail", t("담당자 이메일", "Contact email"), { required: true, type: "email" })}
      {field("contactPhone", t("담당자 전화 (선택)", "Contact phone (optional)"), { type: "tel" })}
    </div>
    <label>{t("신청 부스 타입", "Booth type")}<select value={draft.boothTypeId} onChange={e => { setDraft({ ...draft, boothTypeId: e.target.value }); setSaved(false); }} required>
      {desk.boothTypes.map(type => <option key={type.id} value={type.id}>{[type.name, type.size, type.fee].filter(Boolean).join(" · ")}</option>)}
    </select></label>
    <label>{t("최근 2년 아트페어 참가 이력", "Art fairs in the last two years")}<textarea rows={3} maxLength={fairLimits.history} value={draft.history} onChange={e => { setDraft({ ...draft, history: e.target.value }); setSaved(false); }} placeholder={t("예: 2025 화랑미술제, 2026 아트부산", "e.g. Galleries Art Fair 2025, Art Busan 2026")} /></label>
    <label>{t("운영위원회에 남길 말 (선택)", "Message to the committee (optional)")}<textarea rows={3} maxLength={fairLimits.message} value={draft.message} onChange={e => { setDraft({ ...draft, message: e.target.value }); setSaved(false); }} /></label>
    <p className="support-metadata">{t("신청 내용은 이 페어 운영위원회만 봐요. 참가비는 확정 뒤 운영위원회 안내에 따라 직접 보내요.", "Only this fair's committee sees your application. Fees are paid directly to the committee after confirmation.")}</p>
    {messages.map(message => <p key={message} role="alert">{message}</p>)}
    {saved && <p role="status">{existing ? t("저장했어요.", "Saved.") : t("신청했어요.", "Application sent.")}</p>}
    <div className="support-actions">
      <button className="button button-blue" type="submit" disabled={busy}>{busy ? t("보내는 중…", "Sending…") : existing ? t("신청 내용 저장", "Save application") : t("참가 신청 보내기", "Send application")}</button>
      {existing && <button type="button" className="button button-quiet" disabled={busy} onClick={async () => {
        if (!db || !window.confirm(t("신청을 철회할까요? 철회한 뒤에는 다시 신청할 수 없어요.", "Withdraw this application? You can't apply again afterwards."))) return;
        setBusy(true);
        try { await fairStore(db).withdraw(existing); await onDone(); } catch (err) { setMessages([saveError(err, t)]); } finally { setBusy(false); }
      }}>{t("신청 철회", "Withdraw")}</button>}
    </div>
  </form>;
}

const emptyWork = (artistId: string): FairWork => ({ id: newLocalId(), artistId, titleKo: "", titleEn: "", year: "", mediumKo: "", mediumEn: "", height: "", width: "", depth: "", unit: "cm", imageUrl: "", priceDisplay: "inquiry", price: "", currency: "KRW" });

function ExhibitEditor({ app, t, onSaved }: { app: FairApplication; t: T; onSaved: (app: FairApplication) => void }) {
  const [artists, setArtists] = useState<FairArtist[]>(app.artists);
  const [works, setWorks] = useState<FairWork[]>(app.works);
  const [busy, setBusy] = useState(false), [messages, setMessages] = useState<string[]>([]), [status, setStatus] = useState("");
  const [slug, setSlug] = useState("");
  const setArtist = (id: string, key: keyof FairArtist, value: string) => { setArtists(list => list.map(item => item.id === id ? { ...item, [key]: value } : item)); setStatus(""); };
  const setWork = (id: string, patch: Partial<FairWork>) => { setWorks(list => list.map(item => item.id === id ? { ...item, ...patch } : item)); setStatus(""); };

  async function importProfile() {
    if (!db || !slug.trim()) return;
    setMessages([]);
    try {
      const snapshot = await getDoc(doc(db, "public_profiles", slug.trim().toLowerCase()));
      const data = snapshot.data() as Record<string, unknown> | undefined;
      if (!snapshot.exists() || !data) { setMessages([t("그 주소의 U.A.U 작가 페이지를 찾지 못했어요.", "No U.A.U artist page at that address.")]); return; }
      const artist: FairArtist = { id: newLocalId(), nameKo: String(data.artistName || data.displayName || ""), nameEn: "", profileSlug: snapshot.id };
      const siteWorks = (Array.isArray(data.siteWorks) ? data.siteWorks : []) as Record<string, unknown>[];
      const room = fairLimits.works - works.length;
      const imported = siteWorks.filter(work => work.title && work.imageUrl).slice(0, Math.max(0, Math.min(room, 6))).map(work => ({
        ...emptyWork(artist.id), titleKo: String(work.title || ""), year: String(work.year || ""), mediumKo: String(work.medium || ""),
        height: String(work.sizeHeight || ""), width: String(work.sizeWidth || ""), depth: String(work.sizeDepth || ""), unit: work.sizeUnit === "mm" ? "mm" as const : "cm" as const,
        imageUrl: String(work.displayImageUrl || work.imageUrl || ""), priceDisplay: work.saleStatus === "sold" ? "sold" as const : "inquiry" as const,
      }));
      setArtists(list => [...list, artist]); setWorks(list => [...list, ...imported]); setSlug("");
      setStatus(t(`작가와 작품 ${imported.length}점을 불러왔어요. 영문 정보와 출품할 작품만 남겼는지 확인해 주세요.`, `Added the artist and ${imported.length} works. Check the English fields and keep only the works you're showing.`));
    } catch { setMessages([t("작가 페이지를 불러오지 못했어요.", "Couldn't load that artist page.")]); }
  }

  async function save(submit: boolean) {
    if (!db || busy) return;
    const next = { ...app, artists, works };
    const problems = submit ? exhibitProblems(next) : exhibitProblems(next).filter(key => key === "count");
    if (problems.length) { setMessages(problemMessages(problems, t)); return; }
    setBusy(true); setMessages([]);
    try {
      await fairStore(db).saveExhibits(next, submit);
      onSaved({ ...next, exhibitStatus: submit ? "submitted" : "draft" });
      setStatus(submit ? t("제출했어요. 운영위원회가 출품작 페이지에 올리면 공개돼요. 제출한 뒤에도 고칠 수 있어요.", "Submitted. It goes public when the committee publishes the exhibitor page. You can still edit.") : t("임시 저장했어요.", "Draft saved."));
    } catch (err) { setMessages([saveError(err, t)]); }
    finally { setBusy(false); }
  }

  return <section className="support-block">
    <h2>{t("출품 작가와 작품", "Artists and works")}</h2>
    <p className="support-metadata">{exhibitLabel(app.exhibitStatus, t)} · {t("국문과 영문을 함께 넣으면 출품작 페이지와 도록에 그대로 쓰여요.", "Korean and English go straight into the exhibitor page and catalogue.")}</p>
    {app.exhibitStatus === "revision" && app.revisionNote && <div className="support-record"><p className="support-metadata">{t("운영위원회 수정 요청", "Changes requested by the committee")}</p><p>{app.revisionNote}</p></div>}

    <fieldset className="fair-card"><legend>{t("작가", "Artists")}</legend>
      {artists.map(artist => <div key={artist.id} className="support-columns">
        <label>{t("이름 (국문)", "Name (Korean)")}<input value={artist.nameKo} maxLength={80} onChange={e => setArtist(artist.id, "nameKo", e.target.value)} /></label>
        <label>{t("이름 (영문)", "Name (English)")}<input value={artist.nameEn} maxLength={80} onChange={e => setArtist(artist.id, "nameEn", e.target.value)} /></label>
        <button type="button" className="button button-quiet" onClick={() => { setArtists(list => list.filter(item => item.id !== artist.id)); setWorks(list => list.filter(work => work.artistId !== artist.id)); }}>{t("작가와 그 작품 빼기", "Remove artist and works")}</button>
      </div>)}
      <div className="support-actions">
        {artists.length < fairLimits.artists && <button type="button" className="button button-quiet" onClick={() => setArtists(list => [...list, { id: newLocalId(), nameKo: "", nameEn: "", profileSlug: "" }])}>{t("작가 직접 넣기", "Add an artist")}</button>}
      </div>
      <div className="support-actions">
        <label>{t("U.A.U 작가 페이지 주소로 불러오기", "Import from a U.A.U artist page")}<input value={slug} placeholder="uau.unframe.kr/…" onChange={e => setSlug(e.target.value.replace(/^https?:\/\/[^/]+\//, "").replace(/\/.*$/, ""))} /></label>
        <button type="button" className="button button-quiet" disabled={!slug.trim()} onClick={() => void importProfile()}>{t("불러오기", "Import")}</button>
      </div>
    </fieldset>

    {artists.length > 0 && <fieldset className="fair-card"><legend>{t(`작품 ${works.length}점`, `${works.length} works`)}</legend>
      {works.map((work, index) => <div key={work.id} className="fair-card">
        <p className="support-metadata">{t(`작품 ${index + 1}`, `Work ${index + 1}`)}</p>
        <label>{t("작가", "Artist")}<select value={work.artistId} onChange={e => setWork(work.id, { artistId: e.target.value })}>
          {artists.map(artist => <option key={artist.id} value={artist.id}>{artist.nameKo || artist.nameEn || t("이름 없는 작가", "Unnamed artist")}</option>)}</select></label>
        <div className="support-columns">
          <label>{t("제목 (국문)", "Title (Korean)")}<input value={work.titleKo} maxLength={120} onChange={e => setWork(work.id, { titleKo: e.target.value })} /></label>
          <label>{t("제목 (영문)", "Title (English)")}<input value={work.titleEn} maxLength={120} onChange={e => setWork(work.id, { titleEn: e.target.value })} /></label>
          <label>{t("재료 (국문)", "Medium (Korean)")}<input value={work.mediumKo} maxLength={120} placeholder={t("캔버스에 유채", "")} onChange={e => setWork(work.id, { mediumKo: e.target.value })} /></label>
          <label>{t("재료 (영문)", "Medium (English)")}<input value={work.mediumEn} maxLength={120} placeholder="Oil on canvas" onChange={e => setWork(work.id, { mediumEn: e.target.value })} /></label>
          <label>{t("제작 연도", "Year")}<input value={work.year} maxLength={12} inputMode="numeric" onChange={e => setWork(work.id, { year: e.target.value })} /></label>
          <label>{t("크기 (세로 × 가로 × 깊이)", "Size (H × W × D)")}<span className="support-actions">
            <input aria-label={t("세로", "Height")} value={work.height} maxLength={8} inputMode="decimal" style={{ width: "5em" }} onChange={e => setWork(work.id, { height: e.target.value })} />
            <input aria-label={t("가로", "Width")} value={work.width} maxLength={8} inputMode="decimal" style={{ width: "5em" }} onChange={e => setWork(work.id, { width: e.target.value })} />
            <input aria-label={t("깊이", "Depth")} value={work.depth} maxLength={8} inputMode="decimal" style={{ width: "5em" }} onChange={e => setWork(work.id, { depth: e.target.value })} />
            <select aria-label={t("단위", "Unit")} value={work.unit} style={{ width: "5em" }} onChange={e => setWork(work.id, { unit: e.target.value === "mm" ? "mm" : "cm" })}><option>cm</option><option>mm</option></select>
          </span></label>
          <label>{t("가격 표시", "Price display")}<select value={work.priceDisplay} onChange={e => setWork(work.id, { priceDisplay: e.target.value as FairWork["priceDisplay"] })}>{priceDisplays.map(value => <option key={value} value={value}>{priceDisplayLabel(value, t)}</option>)}</select></label>
          {work.priceDisplay === "price" && <label>{t("가격", "Price")}<span className="support-actions">
            <input value={work.price} maxLength={16} inputMode="numeric" style={{ width: "10em" }} onChange={e => setWork(work.id, { price: e.target.value.replace(/[^\d.,]/g, "") })} />
            <select aria-label={t("통화", "Currency")} value={work.currency} style={{ width: "6em" }} onChange={e => setWork(work.id, { currency: e.target.value as FairWork["currency"] })}>{currencies.map(value => <option key={value}>{value}</option>)}</select>
          </span></label>}
        </div>
        <R2ImageUploader value={work.imageUrl} assetType="work" entityId={`fair-${app.fairId}`} label={t("작품 이미지", "Work image")} description={t("JPG·PNG, 50MB 이하. 도록과 출품작 페이지에 쓰여요.", "JPG or PNG under 50MB, used for the catalogue and exhibitor page.")} onChange={(url, variants) => setWork(work.id, { imageUrl: variants?.displayImageUrl || url })} />
        <button type="button" className="button button-quiet" onClick={() => setWorks(list => list.filter(item => item.id !== work.id))}>{t("이 작품 빼기", "Remove this work")}</button>
      </div>)}
      {works.length < fairLimits.works && <button type="button" className="button button-quiet" onClick={() => setWorks(list => [...list, emptyWork(artists[artists.length - 1].id)])}>{t("작품 더하기", "Add a work")}</button>}
    </fieldset>}

    {messages.map(message => <p key={message} role="alert">{message}</p>)}
    {status && <p role="status">{status}</p>}
    <div className="support-actions">
      <button type="button" className="button button-blue" disabled={busy} onClick={() => void save(true)}>{busy ? t("저장 중…", "Saving…") : t("운영위원회에 제출", "Submit to the committee")}</button>
      <button type="button" className="button button-quiet" disabled={busy} onClick={() => void save(false)}>{t("임시 저장", "Save draft")}</button>
    </div>
  </section>;
}

function NoticesPanel({ desk, app, t, onSaved }: { desk: FairDesk; app: FairApplication; t: T; onSaved: (app: FairApplication) => void }) {
  const [notices, setNotices] = useState<FairNotice[]>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (db) void fairStore(db).notices(desk.id).then(setNotices).catch(() => setNotices([])); }, [desk.id]);
  if (!desk.deadlines.length && !notices?.length) return null;
  return <section className="support-block">
    <h2>{t("운영위원회 공지와 마감", "Notices and deadlines")}</h2>
    {desk.deadlines.length > 0 && <div className="fair-card">
      {desk.deadlines.map(item => {
        const done = deadlineDone(app, item);
        return <label key={item.id}><span>
          <input type="checkbox" checked={done} disabled={item.kind === "exhibits" || busy} onChange={async e => {
            if (!db) return;
            const next = e.target.checked ? [...app.doneDeadlines, item.id] : app.doneDeadlines.filter(id => id !== item.id);
            setBusy(true);
            try { await fairStore(db).markDeadlines(app, next); onSaved({ ...app, doneDeadlines: next }); } catch { /* the box stays as it was */ } finally { setBusy(false); }
          }} /> {item.label}{item.due && ` · ${t("마감", "due")} ${item.due}`}{item.kind === "exhibits" && ` (${t("작품 정보를 제출하면 완료돼요", "done when you submit your works")})`}
        </span></label>;
      })}
    </div>}
    {notices?.map(notice => <article key={notice.id} className="support-record">
      <p className="support-metadata">{notice.createdAt ? notice.createdAt.slice(0, 10) : ""}</p>
      <h3>{notice.title}</h3>{notice.body && <p>{notice.body}</p>}
    </article>)}
  </section>;
}

function PlacePanel({ desk, app, t }: { desk: FairDesk; app: FairApplication; t: T }) {
  const [copied, setCopied] = useState(false);
  const spot = spotFor(desk, app.boothNumber);
  const shareUrl = typeof window !== "undefined" && app.boothNumber ? `${window.location.origin}/fairs/${desk.id}?booth=${encodeURIComponent(app.boothNumber)}` : "";
  if (!app.boothNumber && !desk.schedule.length && !app.loadInSlot) return null;
  return <section className="support-block">
    <h2>{t("우리 부스와 반입·반출", "Our booth and move-in")}</h2>
    {app.boothNumber && <p>{t("부스 번호", "Booth")} <strong>{app.boothNumber}</strong>{app.loadInSlot && ` · ${t("반입 시간", "Move-in")} ${app.loadInSlot}`}</p>}
    {!app.boothNumber && app.loadInSlot && <p>{t("반입 시간", "Move-in")} {app.loadInSlot}</p>}
    {desk.schedule.length > 0 && <ul>{desk.schedule.map(item => <li key={item.id}>{item.label}{item.date && ` · ${item.date}`}{item.time && ` ${item.time}`}</li>)}</ul>}
    {spot && desk.booths.length > 0 && <BoothMap plan={desk.floorPlan} booths={desk.booths} highlight={app.boothNumber} dim={item => item.id !== spot.id} ariaLabel={t("우리 부스 위치", "Our booth on the floor plan")} />}
    {shareUrl && desk.exhibitorsPublished && <div className="support-actions">
      <button type="button" className="button button-quiet" onClick={async () => { try { await navigator.clipboard.writeText(shareUrl); setCopied(true); } catch { setCopied(false); } }}>{copied ? t("링크를 복사했어요", "Link copied") : t("우리 부스 위치 링크 복사", "Copy our booth link")}</button>
      <span className="support-metadata">{t("인스타그램이나 메시지로 보내면 배치도에서 우리 부스가 표시돼요. 참여 작가에게도 보내 주세요.", "Share it on Instagram or in messages; it opens the floor plan with your booth marked. Send it to your artists too.")}</span>
    </div>}
  </section>;
}

function SalesPanel({ desk, app, t }: { desk: FairDesk; app: FairApplication; t: T }) {
  const [entries, setEntries] = useState<SaleEntry[]>();
  const [inquiries, setInquiries] = useState<FairInquiry[]>();
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  useEffect(() => {
    if (!db) return;
    const store = fairStore(db);
    void store.mySales(desk.id, app.uid).then(setEntries).catch(() => setEntries([]));
    void store.myInquiries(desk.id, app.uid).then(setInquiries).catch(() => setInquiries([]));
    void store.exhibitor(desk.id, app.uid).then(found => setPublished(Boolean(found))).catch(() => setPublished(false));
  }, [desk.id, app.uid]);
  if (!app.works.length) return null;
  const entryFor = (workId: string) => entries?.find(item => item.workId === workId);
  const setEntry = (workId: string, patch: Partial<SaleEntry> | null) => setEntries(list => {
    const rest = (list ?? []).filter(item => item.workId !== workId);
    if (patch === null) return rest;
    const current = (list ?? []).find(item => item.workId === workId) ?? { workId, status: "sold" as const, amount: "", note: "" };
    return [...rest, { ...current, ...patch }];
  });
  const totals = saleTotals(entries ?? [], app.works);
  return <section className="support-block">
    <h2>{t("QR 가격표·문의·판매 기록", "QR labels, inquiries and sales")}</h2>
    <p className="support-record">{privacyNote(t)}</p>
    <div className="support-actions">
      <Link className="button button-blue" href={`/fairs/${desk.id}/booth/labels`}>{t("QR 라벨 인쇄하기", "Print QR labels")}</Link>
      <span className="support-metadata">{desk.exhibitorsPublished && published ? t("QR을 찍으면 작품 정보와 문의 칸이 열려요.", "Scanning opens the work and an inquiry form.") : t("QR 페이지는 운영위원회가 출품작 페이지를 공개하면 열려요. 라벨은 지금 인쇄해 둬도 돼요.", "QR pages open once the committee publishes the exhibitor page. You can print the labels now.")}</span>
    </div>

    <h3>{t(`받은 문의 ${inquiries?.length ?? 0}건`, `${inquiries?.length ?? 0} inquiries`)}</h3>
    {inquiries?.length === 0 && <p className="support-metadata">{t("아직 받은 문의가 없어요.", "No inquiries yet.")}</p>}
    {inquiries?.map(item => <article key={item.id} className="support-record">
      <p className="support-metadata">{item.createdAt ? item.createdAt.slice(0, 16).replace("T", " ") : ""} · {item.workTitle}</p>
      <p><strong>{item.name}</strong> · {item.contact}</p><p>{item.message}</p>
    </article>)}

    <h3>{t("판매·예약 기록", "Sales and holds")}</h3>
    <p>{t(`판매 ${totals.sold}점 · 예약 ${totals.reserved}점`, `${totals.sold} sold · ${totals.reserved} on hold`)}{Object.entries(totals.totals).map(([currency, amount]) => ` · ${formatPrice({ price: String(amount), currency: currency as FairWork["currency"] })}`).join("")}</p>
    <div className="fair-table-wrap"><table className="fair-table">
      <thead><tr><th>{t("작품", "Work")}</th><th>{t("상태", "Status")}</th><th>{t("금액 (나만 보임)", "Amount (only you)")}</th><th>{t("메모 (나만 보임)", "Note (only you)")}</th></tr></thead>
      <tbody>{app.works.map(work => {
        const entry = entryFor(work.id);
        return <tr key={work.id}>
          <td>{work.titleKo || work.titleEn}</td>
          <td><select value={entry?.status ?? ""} onChange={e => setEntry(work.id, e.target.value ? { status: e.target.value as SaleEntry["status"] } : null)}>
            <option value="">—</option><option value="reserved">{t("예약", "On hold")}</option><option value="sold">{t("판매", "Sold")}</option></select></td>
          <td><input value={entry?.amount ?? ""} disabled={!entry} inputMode="numeric" maxLength={16} onChange={e => setEntry(work.id, { amount: e.target.value.replace(/[^\d.,]/g, "") })} /></td>
          <td><input value={entry?.note ?? ""} disabled={!entry} maxLength={200} onChange={e => setEntry(work.id, { note: e.target.value })} /></td>
        </tr>;
      })}</tbody>
    </table></div>
    {message && <p role="status">{message}</p>}
    <div className="support-actions">
      <button type="button" className="button button-blue" disabled={busy || entries === undefined} onClick={async () => {
        if (!db || !entries) return;
        setBusy(true); setMessage("");
        try { await fairStore(db).saveSales(desk.id, app.uid, entries); setMessage(t("판매 기록을 저장했어요. 공개 페이지는 아래 버튼을 눌러야 바뀌어요.", "Sales saved. The public page changes only when you press the button below.")); }
        catch (err) { setMessage(saveError(err, t)); }
        finally { setBusy(false); }
      }}>{t("판매 기록 저장", "Save sales")}</button>
      {published && <button type="button" className="button button-quiet" disabled={busy || entries === undefined} onClick={async () => {
        if (!db || !entries) return;
        setBusy(true); setMessage("");
        try { await fairStore(db).saveSales(desk.id, app.uid, entries); await fairStore(db).refreshMyBooth(app, entries); setMessage(t("공개 페이지에 반영했어요. 판매한 작품은 '판매 완료'로만 보이고 금액은 보이지 않아요.", "Updated the public page. Sold works show 'Sold' without the amount.")); }
        catch (err) { setMessage(saveError(err, t)); }
        finally { setBusy(false); }
      }}>{t("공개 페이지에 판매 완료 반영", "Show sold works on the public page")}</button>}
    </div>
    {published && <p className="support-metadata">{t("이 버튼은 작품 정보 수정 내용도 공개 페이지에 함께 반영해요.", "This button also publishes any edits you made to your works.")}</p>}
  </section>;
}
