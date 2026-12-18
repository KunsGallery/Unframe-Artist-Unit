"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { addDoc, collection, doc, getDocFromServer, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { ArrowUpRight, Copy, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { MetaLine } from "../../components";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx, type Locale } from "../../i18n-shared";
import { useUserProfile } from "../../profile";
import { publicPortfolioRoomImages, readRoomDraft, readViewingRoom, roomContentForSave, type RoomWork, type ViewingRoom } from "../../viewing/viewing-room-model";
import { DashboardSidebar } from "../dashboard-sidebar";
import { PrivateRoomUpload } from "./private-room-upload";
import "./viewing-room.css";

const blankWork = (): RoomWork => ({ id: crypto.randomUUID(), title: "", year: "", medium: "", dimensions: "" });
const roomPath = "private_viewing_rooms";
const blankFields = () => ({ title: "", intro: "", works: [blankWork()] });
type RoomState = { room: ViewingRoom | null; pending: boolean };

function RoomEditor({ uid, displayName, locale }: { uid: string; displayName?: string | null; locale: Locale }) {
  const { profile } = useUserProfile(uid);
  const slug = profile?.publicSlug;
  const [state, setState] = useState<RoomState>({ room: null, pending: true });
  const { room } = state;
  const [fields, setFields] = useState(blankFields);
  const [pageDirty, setPageDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<"open" | "close" | null>(null);
  const confirmationRef = useRef<HTMLElement>(null);
  useEffect(() => { if (confirm) confirmationRef.current?.focus(); }, [confirm]);
  const [readFailed, setReadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [available, setAvailable] = useState(false);
  const [publicOptions, setPublicOptions] = useState<ReturnType<typeof publicPortfolioRoomImages>>([]);
  const draftKey = `uau/viewing-room/draft-v1/${uid}`;
  const dirty = useRef(false), actionRunning = useRef(false), loadedRoom = useRef<string | null>(null);
  const canChangeAccess = !state.pending && !readFailed && !busy;
  const newLinksCanOpen = canChangeAccess && uploading.length === 0;
  const formLocked = state.pending || readFailed || busy;
  const artistName = profile?.artistName || profile?.displayName || displayName || "u.a.u artist";
  const content = useMemo(() => roomContentForSave({ ...fields, artistName }), [fields, artistName]);

  useEffect(() => {
    if (!db) { setReadFailed(true); return; }
    setReadFailed(false);
    return onSnapshot(query(collection(db, roomPath), where("ownerUid", "==", uid)), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      const current = snapshot.docs[0];
      const next = current ? readViewingRoom(current.id, current.data()) : null;
      if (current && !next) { setReadFailed(true); return; }
      if (loadedRoom.current !== (next?.id || "") || !dirty.current) {
        if (next) setFields({ title: next.title, intro: next.intro, works: next.works.length ? next.works : [blankWork()] });
        else if (loadedRoom.current === null) {
          try {
            const raw = sessionStorage.getItem(draftKey);
            if (raw) {
              const draft = readRoomDraft(JSON.parse(raw));
              if (draft) setFields(draft);
            }
          } catch { /* Storage can be disabled. */ }
        }
        loadedRoom.current = next?.id || "";
      }
      setState({ room: next, pending: false });
    }, () => setReadFailed(true));
  }, [uid, draftKey, retry]);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/viewing-room/upload", { cache: "no-store", signal: abort.signal })
      .then(async response => response.ok && (await response.json() as { available?: boolean }).available === true)
      .then(setAvailable).catch(() => undefined);
    return () => abort.abort();
  }, []);

  useEffect(() => {
    let current = true;
    setPublicOptions([]);
    if (slug && db) void getDocFromServer(doc(db, "public_profiles", slug)).then(snapshot => {
      if (current) setPublicOptions(publicPortfolioRoomImages(snapshot.data(), uid));
    }).catch(() => undefined);
    return () => { current = false; };
  }, [uid, slug]);

  function mark(next: (previous: typeof fields) => typeof fields) {
    dirty.current = true; setPageDirty(true); setFields(next); setConfirm(null);
  }
  function updateWork(id: string, patch: Partial<RoomWork>) {
    mark(previous => ({ ...previous, works: previous.works.map(work => work.id === id ? { ...work, ...patch } : work) }));
  }
  function privateAttach(id: string, key: string) {
    mark(previous => ({ ...previous, works: previous.works.map(work => {
      if (work.id !== id) return work;
      const { imageUrl: _legacy, imageSource: _public, ...draft } = work;
      return { ...draft, privateAssetKey: key };
    }) }));
  }
  function applyPublishedWork(id: string, selected: string) {
    const source = publicOptions.find(work => work.id === selected);
    if (!source) return;
    mark(previous => ({ ...previous, works: previous.works.map(work => work.id !== id ? work : { ...source, id }) }));
  }
  function setWorkUploading(id: string, working: boolean) {
    setUploading(previous => working ? Array.from(new Set([...previous, id])) : previous.filter(key => key !== id));
  }

  function saveLocalDraft() {
    if (!newLinksCanOpen || room) return;
    setError(""); setNotice("");
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(readRoomDraft(fields)));
      setNotice(tx(locale, "Draft saved for this tab only. No link has been created.", "이 탭에만 초안을 저장했어요. 공유 링크는 아직 만들지 않았습니다."));
    } catch { setError(tx(locale, "This browser couldn't keep the draft. Leave this tab open to keep editing.", "브라우저에 초안을 저장하지 못했어요. 계속 편집하려면 이 탭을 열어 두세요.")); }
  }

  async function saveContents() {
    if (!room || !db || !content || !newLinksCanOpen || actionRunning.current) return;
    actionRunning.current = true; setBusy(true); setError(""); setNotice(""); setConfirm(null);
    try {
      await updateDoc(doc(db, roomPath, room.id), { ...content, updatedAt: serverTimestamp() });
      dirty.current = false; setPageDirty(false);
      setNotice(tx(locale, "Content saved without changing link access.", "내용을 저장했어요. 링크 공개 상태는 바뀌지 않았습니다."));
    } catch { setError(tx(locale, "Couldn't save changes. Your link status was not changed by this action.", "내용을 저장하지 못했어요. 이 작업으로 링크 상태가 바뀌지는 않았습니다.")); }
    finally { actionRunning.current = false; setBusy(false); }
  }

  async function changeAccess(next: boolean) {
    if (!db || !canChangeAccess || actionRunning.current || (next && (!newLinksCanOpen || (!room && (!slug || !content)) || (!!room && pageDirty))) || (!next && !room)) return;
    if (room && room.active === next) { setConfirm(null); return; }
    actionRunning.current = true; setBusy(true); setError(""); setNotice(""); setConfirm(null);
    try {
      if (room) {
        await updateDoc(doc(db, roomPath, room.id), { active: next, updatedAt: serverTimestamp() });
      } else if (next && slug && content) {
        // Existing deployed rules require active=true on create. Drafts don't write
        // Firestore. Only this explicit, confirmed first-publish action creates a document.
        const created = await addDoc(collection(db, roomPath), {
          ...content, ownerUid: uid, artistSlug: slug, active: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        dirty.current = false; setPageDirty(false);
        setState({ pending: false, room: { ...content, id: created.id, ownerUid: uid, artistSlug: slug, active: true } });
        try { sessionStorage.removeItem(draftKey); } catch { /* No local draft to remove. */ }
      }
      setNotice(next ? tx(locale, "Invitation link is on.", "초대 링크를 켰어요.") :
        tx(locale, "Invitation link is off. Saved work is unchanged.", "초대 링크를 껐어요. 저장한 작품은 그대로입니다."));
    } catch { setError(tx(locale, "Couldn't change link access. Check the current link status before sharing.", "링크 상태를 변경하지 못했어요. 공유하기 전 현재 상태를 확인해 주세요.")); }
    finally { actionRunning.current = false; setBusy(false); }
  }

  async function copyLink() {
    if (!room?.active) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/viewing/${room.id}`);
      setNotice(tx(locale, "Invitation link copied.", "초대 링크를 복사했어요."));
    } catch { setError(tx(locale, "Clipboard unavailable. Copy the address from the room link.", "복사할 수 없어요. 룸 링크에서 주소를 직접 복사해 주세요.")); }
  }

  const accessConfirmation = confirm && (<aside className="viewing-confirm" tabIndex={-1} ref={confirmationRef} aria-label={tx(locale,"Confirm link access","링크 상태 변경 확인")}><p>{confirm === "open" ? (room ?
      tx(locale, "Anyone who kept the previous link can open this room again.", "이전에 받은 링크를 가지고 있는 사람도 다시 관람할 수 있어요.") :
      tx(locale, "Create a link that anyone who receives it can open and forward?", "받은 사람이 관람하거나 전달할 수 있는 초대 링크를 만들까요?")) :
      tx(locale, "Close this invitation? It will stop opening for guests until you turn it on again.", "초대 링크를 끌까요? 다시 켤 때까지 관람객은 열 수 없어요.")}</p>
      <div><button type="button" className="button button-blue" disabled={confirm === "open" ? !newLinksCanOpen : !canChangeAccess} onClick={() => void changeAccess(confirm === "open")}>{confirm === "open" ? tx(locale,"Confirm and turn on","확인하고 켜기") : tx(locale,"Confirm and turn off","확인하고 끄기")}</button>
      <button type="button" className="button button-outline" onClick={() => setConfirm(null)}>{tx(locale,"Cancel","취소")}</button></div>
    </aside>);

  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="viewing"/><section className="dashboard-main viewing-room-editor">
    <div className="dashboard-top"><div><MetaLine>{tx(locale, "MY U.A.U / PRIVATE PREVIEW", "MY U.A.U / 프라이빗 프리뷰")}</MetaLine>
      <h1>{tx(locale, "A room before\nthe opening.", "공개 전,\n먼저 건네는 방.")}</h1></div></div>
    <p className="viewing-room-lede">{tx(locale, "Choose work for a small audience. Save the content and control invitation access separately.", "먼저 보여주고 싶은 작업을 골라보세요. 작품 저장과 초대 링크 공개는 따로 관리할 수 있어요.")}</p>
    {readFailed ? <div className="admin-alert is-error" role="alert">{tx(locale, "Couldn't load your viewing room.", "뷰잉룸을 불러오지 못했어요.")} <button type="button" className="button button-outline" onClick={() => setRetry(value => value + 1)}>{tx(locale, "Try again", "다시 시도")}</button></div> :
      state.pending ? <p className="admin-alert" role="status">{tx(locale, "Checking link status…", "현재 링크 상태를 확인하는 중이에요…")}</p> : null}
    {!slug && <p className="admin-alert">{tx(locale, "Save your artist profile before creating a viewing room.", "뷰잉룸을 만들기 전에 아티스트 프로필을 저장해 주세요.")} <Link href="/dashboard/profile">{tx(locale, "Open profile", "프로필 열기")} <ArrowUpRight size={13}/></Link></p>}
    {error && <p role="alert" className="admin-alert is-error">{error}</p>}{notice && <p role="status" className="admin-alert">{notice}</p>}
    <div className="viewing-room-status">
      <strong>{state.pending ? "…" : room?.active ? tx(locale,"Link on","초대 링크 켜짐") : room ? tx(locale,"Link off","초대 링크 꺼짐") : tx(locale,"Unshared draft","공유 전 초안")}</strong>
      {room?.active && <><button type="button" className="button button-outline" onClick={() => void copyLink()}><Copy size={14}/>{tx(locale, "Copy invitation link", "초대 링크 복사")}</button><Link className="text-link" href={`/viewing/${room.id}`} target="_blank" rel="noopener noreferrer">{tx(locale, "Open guest view", "관람 화면 열기")} <ArrowUpRight size={14}/></Link></>}
      {room?.active && <button type="button" className="button button-outline" disabled={!canChangeAccess} onClick={() => setConfirm("close")}><EyeOff size={14}/>{tx(locale, "Turn off invitation link", "초대 링크 끄기")}</button>}
    </div>
    {confirm === "close" && accessConfirmation}
    <div className="viewing-room-warning"><EyeOff size={17} aria-hidden="true"/><p>{tx(locale, "Anyone with a live invitation link can forward it or save an image. Turning it off blocks new visits and protected image requests, but won't recall files or copies already downloaded. Images previously uploaded as public stay public.", "링크를 받은 사람은 전달하거나 이미지를 저장할 수 있어요. 링크를 끄면 새 관람과 비공개 이미지 요청을 막지만, 이미 저장한 사본은 회수되지 않아요. 이전에 공개 주소로 올린 이미지는 그대로 공개 상태입니다.")}</p></div>
    {!available && <p className="viewing-room-storage-note">{tx(locale, "Private image upload isn't available right now. You can use a work already on your public artist page, but don't upload unpublished work through a public uploader.", "아직 비공개 이미지 업로드를 사용할 수 없어요. 이미 공개한 내 작품은 불러올 수 있지만 미공개 작품은 공개 업로더로 올리지 마세요.")}</p>}
    <label className="viewing-room-field">{tx(locale, "Viewing room title", "뷰잉룸 제목")}<input disabled={formLocked} value={fields.title} onChange={event => { const title = event.currentTarget.value; mark(previous => ({ ...previous, title })); }} maxLength={100} placeholder={tx(locale, "New works · private preview", "신작 · 프라이빗 프리뷰")}/></label>
    <label className="viewing-room-field">{tx(locale, "A note for invited viewers", "초대 관람객에게 전할 말")}<textarea disabled={formLocked} value={fields.intro} onChange={event => { const intro = event.currentTarget.value; mark(previous => ({ ...previous, intro })); }} rows={3} maxLength={1000}/></label>
    <div className="viewing-room-work-heading"><div><MetaLine>{tx(locale, "SELECTED WORKS", "먼저 보여줄 작품")}</MetaLine><p>{tx(locale, "Up to 9 works. Only entries with both a title and image are included when saved to a room.", "최대 9점까지 추가할 수 있어요. 룸에는 제목과 이미지가 있는 작품만 저장됩니다.")}</p></div>
      <button type="button" className="button button-outline" disabled={formLocked || fields.works.length >= 9} onClick={() => mark(previous => ({ ...previous, works: [...previous.works, blankWork()] }))}><Plus size={14}/>{tx(locale, "Add a work", "작품 추가")}</button></div>
    <div className="viewing-room-works">{fields.works.map((work, index) => <article className="viewing-room-work" key={work.id}>
      <div className="viewing-room-work-top"><span>0{index + 1}</span><button type="button" disabled={formLocked || uploading.includes(work.id)} aria-label={tx(locale, "Remove work", "작품 삭제")} onClick={() => mark(previous => ({ ...previous, works: previous.works.filter(item => item.id !== work.id) }))}><Trash2 size={14}/></button></div>
      <label>{tx(locale, "Title", "작품명")}<input disabled={formLocked} value={work.title} onChange={event => updateWork(work.id, { title: event.currentTarget.value })} maxLength={120}/></label>
      <div className="profile-two-up"><label>{tx(locale, "Year", "연도")}<input disabled={formLocked} value={work.year} onChange={event => updateWork(work.id, { year: event.currentTarget.value })} maxLength={20}/></label>
        <label>{tx(locale, "Dimensions", "규격")}<input disabled={formLocked} value={work.dimensions} onChange={event => updateWork(work.id, { dimensions: event.currentTarget.value })} maxLength={80}/></label></div>
      <label>{tx(locale, "Medium", "재료 / 매체")}<input disabled={formLocked} value={work.medium} onChange={event => updateWork(work.id, { medium: event.currentTarget.value })} maxLength={120}/></label>
      {work.imageUrl && <div className="viewing-public-image"><img src={work.imageUrl} alt={work.title} referrerPolicy="no-referrer"/><small>{work.imageSource === "public_portfolio" ? tx(locale,"Already public · artist portfolio","공개 이미지 · 내 포트폴리오") : tx(locale,"Legacy image with a public address","기존 이미지 · 공개 주소가 있음")}</small></div>}
      <PrivateRoomUpload assetKey={work.privateAssetKey} artistSlug={slug} locale={locale} available={available} disabled={formLocked} onAttach={key => privateAttach(work.id, key)} onUploading={working => setWorkUploading(work.id, working)} />
      {publicOptions.length > 0 && <label className="viewing-public-choice">{tx(locale, "Use an already-public work instead", "이미 공개한 내 작품 불러오기")}
        <select disabled={formLocked || uploading.includes(work.id)} value="" onChange={event => applyPublishedWork(work.id, event.currentTarget.value)}><option value="">{tx(locale,"Choose public work","공개 작품 선택")}</option>{publicOptions.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}</select></label>}
    </article>)}</div>
    <div className="viewing-room-save-row">
      {room ? <button type="button" className="button button-blue" disabled={!newLinksCanOpen || !content || !pageDirty} onClick={() => void saveContents()}>{tx(locale, "Save content", "내용 저장")}</button> :
        <button type="button" className="button button-outline" disabled={!newLinksCanOpen} onClick={saveLocalDraft}>{tx(locale, "Save draft in this tab", "이 탭에 초안 저장")}</button>}
      {!room?.active && <button type="button" className="button button-blue" disabled={!newLinksCanOpen || (room ? pageDirty : !content || !slug)} onClick={() => setConfirm("open")}><Eye size={14}/>{tx(locale, "Turn on invitation link", "초대 링크 켜기")}</button>}
      {room && !room.active && pageDirty && <small>{tx(locale, "Save your changes before reopening the link.", "링크를 다시 켜기 전에 내용부터 저장해 주세요.")}</small>}
      {!room && <small>{tx(locale, "A tab draft is not saved to your account and ends when this tab closes.", "이 탭에 저장한 초안은 계정에 올라가지 않고 탭을 닫으면 사라져요.")}</small>}
    </div>
    {confirm === "open" && accessConfirmation}

  </section></div></main>;
}

export default function PrivateViewingRoomPage() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  if (loading) return <main className="dashboard-page page-wrap"><p role="status">{tx(locale, "Loading…", "불러오는 중…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap"><Link href="/login">{tx(locale, "Sign in to manage a viewing room.", "뷰잉룸 관리를 위해 로그인해 주세요.")}</Link></main>;
  return <RoomEditor key={user.uid} uid={user.uid} displayName={user.displayName} locale={locale} />;
}
