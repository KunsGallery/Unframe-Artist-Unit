"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, LoaderCircle, Play, Trash2, Video, X } from "lucide-react";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx, type Locale } from "../i18n-shared";
import { uploadToR2 } from "../r2-upload";
import { makeImageVariants } from "../image-variants";
import { AuthorName } from "../community/community-client";
import { kstWeek } from "../community/activity-model";
import { inWeek, normalizeStudioDraft, programLimits, programReward, studioMaxPhotos, studioMinPhotos, weekLabel } from "../programs/programs-model";
import { ProgramStamp, ProgramsTabs, errorText, readDraw, readStudio, useDocument, useProgramViewer, type StudioPost } from "../programs/programs-client";

const videoMaxBytes = 50 * 1024 * 1024;

export default function OpenStudioPage() {
  const { locale } = useLanguage();
  const viewer = useProgramViewer();
  const week = useMemo(() => kstWeek(new Date()), []);
  const feature = useDocument(["program_feature", "studio"], readDraw);
  const [posts, setPosts] = useState<StudioPost[]>([]);
  const [ready, setReady] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!db) { setReady(true); return; }
    return onSnapshot(query(collection(db, "studio_posts"), where("hidden", "==", false)), (snapshot) => {
      setPosts(snapshot.docs.map((item) => readStudio(item.id, item.data())).sort((a, b) => (b.createdAt?.getTime() ?? Date.now()) - (a.createdAt?.getTime() ?? Date.now())));
      setReady(true);
    }, () => setReady(true));
  }, []);

  const picks = feature.value?.winners ?? [];
  const pickIds = new Set(picks.map((pick) => pick.postId));
  const thisWeek = posts.filter((post) => !post.createdAt || inWeek(post.createdAt, week));
  const opened = posts.find((post) => post.id === openId) ?? null;

  return <main className="programs-page">
    <ProgramsTabs active="studio" locale={locale} />
    <header className="programs-hero studio-hero">
      <div className="programs-hero-meta"><span>U.A.U OPEN STUDIO</span><span>{weekLabel(week, locale === "en" ? "en" : "ko")}</span><span>{tx(locale, `${thisWeek.length} shared this week`, `이번 주 ${thisWeek.length}개 공개`)}</span></div>
      <h1 className="studio-title"><span>{tx(locale, "Open", "오픈")}</span><em>{tx(locale, "Studio", "스튜디오")}</em></h1>
      <div className="programs-hero-copy">
        <p className="programs-lead">{tx(locale, "Not the finished work: the making of it. A process video, or three photos from the bench, puts you in this week's draw.", "완성작 말고, 만드는 중인 것. 작업 영상 하나나 작업대 사진 3장이면 이번 주 추첨에 들어가요.")}</p>
        <ol className="programs-rules">
          <li><b>01</b><span>{tx(locale, "Reviewed U.A.U artists share a process video or three photos or more.", "심사를 통과한 U.A.U 작가가 작업 영상이나 과정 사진 3장 이상을 올려요.")}</span></li>
          <li><b>02</b><span>{tx(locale, `Every week one or two are drawn at random for the U.A.U main page and ${programReward} credits.`, `매주 1~2명을 무작위로 뽑아 메인에 소개하고 ${programReward} 크레딧을 드려요.`)}</span></li>
          <li><b>03</b><span>{tx(locale, "Sharing more than once a week doesn't add chances. Last week's picks sit one draw out.", "한 주에 여러 번 올려도 기회는 한 번이에요. 지난주 뽑힌 작가는 한 번 쉬어요.")}</span></li>
        </ol>
        {viewer.canJoin ? <button type="button" className="button button-blue" onClick={() => setSharing(true)}><Video size={15} /> {tx(locale, "Share your process", "작업 과정 올리기")}</button>
          : !viewer.loading && <p className="programs-muted">{!viewer.uid ? <><Link className="text-link" href="/login">{tx(locale, "Sign in", "로그인")}</Link> {tx(locale, "with your artist account to share.", "하면 작가 계정으로 올릴 수 있어요.")}</> : viewer.profile?.accountType === "artist" ? <>{tx(locale, "Pass the free crew review to share.", "무료 크루 심사를 통과하면 올릴 수 있어요.")} <Link className="text-link" href="/dashboard/start">{tx(locale, "Profile steps", "프로필 채우기")}</Link></> : tx(locale, "Sharing is for artist accounts.", "작가 계정으로 올릴 수 있어요.")}</p>}
      </div>
    </header>

    {sharing && <ShareForm locale={locale} viewer={viewer} onClose={() => setSharing(false)} />}

    {picks.length > 0 && feature.value && <section className="programs-section" aria-labelledby="picks-title">
      <div className="programs-section-head"><h2 id="picks-title">{tx(locale, `Drawn · ${weekLabel(feature.value.period, "en")}`, `${weekLabel(feature.value.period)} 추첨`)}</h2><p>{tx(locale, `Drawn at random from ${feature.value.poolSize} artists.`, `작업을 공개한 작가 ${feature.value.poolSize}명 가운데 무작위로 뽑았어요.`)}{feature.value.noticePostId && <> <Link href={`/community/${feature.value.noticePostId}`}>{tx(locale, "Notice", "추첨 공지")}</Link></>}</p></div>
      <div className="studio-picks">{picks.map((pick) => <button key={pick.postId || pick.uid} type="button" className="studio-pick" onClick={() => pick.postId && setOpenId(pick.postId)}>
        <span className="studio-pick-frame"><img src={pick.imageUrl} alt="" loading="lazy" />{pick.video && <span className="studio-play"><Play size={18} /></span>}<span className="programs-stamp-corner"><ProgramStamp word="DRAWN" line={feature.value!.period.slice(2).replace(/-/g, ".")} size={56} label={tx(locale, "Drawn this week", "이번 주 추첨 당첨")} /></span></span>
        <strong>{pick.name}</strong><span>{pick.title}</span>
      </button>)}</div>
    </section>}

    <section className="programs-section" aria-labelledby="studio-title">
      <div className="programs-section-head"><h2 id="studio-title">{tx(locale, "From the studios", "작업실에서")}</h2><p>{tx(locale, "Newest first. This week's posts are in the coming draw.", "새로 올라온 순서예요. 이번 주 글이 다음 추첨에 들어가요.")}</p></div>
      {ready && posts.length === 0 && <div className="empty-state"><h2>{tx(locale, "The studio doors are about to open.", "작업실 문이 곧 열려요.")}</h2><p>{tx(locale, "The first process post will appear here.", "첫 작업 과정이 여기에 올라와요.")}</p></div>}
      <div className="studio-grid">{posts.map((post) => <button key={post.id} type="button" className="studio-card" onClick={() => setOpenId(post.id)}>
        <span className="studio-card-frame"><img src={post.coverUrl} alt="" loading="lazy" />{post.videoUrl ? <span className="studio-play"><Play size={16} /></span> : <span className="studio-count">{post.photos.length}</span>}{pickIds.has(post.id) && <span className="programs-stamp-corner"><ProgramStamp word="DRAWN" line="U.A.U" size={42} label={tx(locale, "Drawn", "추첨 당첨")} /></span>}</span>
        <span className="studio-card-meta">{post.createdAt && inWeek(post.createdAt, week) ? <i>{tx(locale, "This week", "이번 주")}</i> : <i className="is-quiet">{post.createdAt ? post.createdAt.toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", { month: "short", day: "numeric" }) : ""}</i>}<span>{post.videoUrl ? tx(locale, "Video", "영상") : tx(locale, `${post.photos.length} photos`, `사진 ${post.photos.length}장`)}</span></span>
        <strong>{post.title}</strong>
        <span className="studio-card-author">{post.authorName}</span>
      </button>)}</div>
    </section>

    {opened && <StudioViewer post={opened} locale={locale} canDelete={opened.uid === viewer.uid || viewer.isAdmin} onClose={() => setOpenId(null)} />}
  </main>;
}

function StudioViewer({ post, locale, canDelete, onClose }: { post: StudioPost; locale: Locale; canDelete: boolean; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const photos = post.photos.length ? post.photos : [post.coverUrl];
  return <dialog ref={dialog} className="studio-viewer" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }} aria-label={post.title}>
    <div className="studio-viewer-media">
      {post.videoUrl ? <video src={post.videoUrl} poster={post.coverUrl} controls playsInline preload="metadata" /> : <>
        <img src={photos[at]} alt={tx(locale, `${post.title}, photo ${at + 1}`, `${post.title}, 사진 ${at + 1}`)} />
        {photos.length > 1 && <div className="studio-viewer-steps"><button type="button" onClick={() => setAt((at - 1 + photos.length) % photos.length)} aria-label={tx(locale, "Previous photo", "이전 사진")}><ArrowLeft size={16} /></button><span>{at + 1} / {photos.length}</span><button type="button" onClick={() => setAt((at + 1) % photos.length)} aria-label={tx(locale, "Next photo", "다음 사진")}><ArrowRight size={16} /></button></div>}
      </>}
    </div>
    <div className="studio-viewer-copy">
      <button type="button" className="studio-viewer-close" onClick={() => dialog.current?.close()} aria-label={tx(locale, "Close", "닫기")}><X size={18} /></button>
      <span className="programs-kicker">{tx(locale, "Open studio", "오픈 스튜디오")}{post.createdAt ? ` · ${post.createdAt.toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", { year: "numeric", month: "short", day: "numeric" })}` : ""}</span>
      <h2>{post.title}</h2>
      <p><AuthorName name={post.authorName} slug={post.authorSlug} locale={locale} /></p>
      {post.note && <p className="studio-viewer-note">{post.note}</p>}
      {canDelete && <button type="button" className="button button-quiet" disabled={busy} onClick={async () => { if (!db || !window.confirm(tx(locale, "Delete this post?", "이 글을 지울까요?"))) return; setBusy(true); try { await deleteDoc(doc(db, "studio_posts", post.id)); dialog.current?.close(); } catch { setBusy(false); } }}><Trash2 size={14} /> {tx(locale, "Delete", "지우기")}</button>}
    </div>
  </dialog>;
}

/** Grabs a frame a second in (or a third of the way, for short clips) as the cover. */
async function coverFromVideo(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.preload = "auto"; video.src = url;
    await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error("video")); });
    video.currentTime = Math.min(1, (video.duration || 3) / 3);
    await new Promise<void>((resolve, reject) => { video.onseeked = () => resolve(); video.onerror = () => reject(new Error("video")); });
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale)); canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("video")), "image/jpeg", .86));
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-cover.jpg`, { type: "image/jpeg" });
  } finally { URL.revokeObjectURL(url); }
}

function ShareForm({ locale, viewer, onClose }: { locale: Locale; viewer: ReturnType<typeof useProgramViewer>; onClose: () => void }) {
  const [mode, setMode] = useState<"video" | "photos">("video");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [progress, setProgress] = useState<string>("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const entityId = `studio-${viewer.uid || "artist"}`;

  const pickVideo = async (file?: File) => {
    if (!file) return;
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type) || file.size > videoMaxBytes) { setError(tx(locale, "Choose an MP4, WebM or MOV video up to 50MB.", "MP4, WebM, MOV 영상을 50MB 안으로 골라 주세요.")); return; }
    setError(""); setProgress("0%");
    try {
      const cover = await coverFromVideo(file).catch(() => null);
      const uploaded = await uploadToR2(file, { assetType: "studio-process", entityId, onProgress: (value) => setProgress(`${value}%`) });
      setVideoUrl(uploaded.publicUrl);
      if (cover) setCoverUrl((await uploadToR2(cover, { assetType: "work", entityId })).publicUrl);
      else setError(tx(locale, "The video is up, but a cover frame couldn't be made from it. Try an MP4 file.", "영상은 올렸지만 표지 장면을 만들지 못했어요. MP4 파일로 다시 시도해 주세요."));
    } catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); } finally { setProgress(""); }
  };

  const pickPhotos = async (files: File[]) => {
    const room = studioMaxPhotos - photos.length;
    const chosen = files.filter((file) => ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)).slice(0, room);
    if (!chosen.length) return;
    setError("");
    const added: string[] = [];
    try {
      for (let index = 0; index < chosen.length; index += 1) {
        const file = chosen[index];
        setProgress(`${index + 1} / ${chosen.length}`);
        const variants = await makeImageVariants(file).catch(() => null);
        const uploaded = await uploadToR2(variants ? variants.display.file : file, { assetType: "work", entityId });
        added.push(uploaded.publicUrl);
      }
    } catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); } finally { setPhotos((current) => [...current, ...added].slice(0, studioMaxPhotos)); setProgress(""); }
  };

  const submit = async () => {
    if (!db || !viewer.uid) return;
    setError("");
    let clean;
    try { clean = normalizeStudioDraft(mode === "video" ? { title, note, videoUrl, coverUrl } : { title, note, photos }); } catch (problem) { setError(errorText(locale, problem)); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, "studio_posts"), { uid: viewer.uid, authorName: viewer.authorName, authorSlug: viewer.authorSlug, ...clean, hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      onClose();
    } catch (problem) { setError(errorText(locale, problem)); setBusy(false); }
  };

  const uploading = Boolean(progress);
  return <section className="programs-form studio-form" aria-label={tx(locale, "Share your process", "작업 과정 올리기")}>
    <div className="programs-form-media">
      <div className="studio-mode" role="radiogroup" aria-label={tx(locale, "What to share", "올릴 것")}>
        <button type="button" role="radio" aria-checked={mode === "video"} className={mode === "video" ? "is-on" : ""} onClick={() => setMode("video")}><Video size={15} /> {tx(locale, "Video", "영상")}</button>
        <button type="button" role="radio" aria-checked={mode === "photos"} className={mode === "photos" ? "is-on" : ""} onClick={() => setMode("photos")}><ImagePlus size={15} /> {tx(locale, `Photos (${studioMinPhotos}+)`, `사진 ${studioMinPhotos}장 이상`)}</button>
      </div>
      {mode === "video" ? <div className="studio-drop">
        {videoUrl ? <video src={videoUrl} poster={coverUrl || undefined} controls playsInline preload="metadata" /> : <button type="button" disabled={uploading} onClick={() => videoInput.current?.click()}>{uploading ? <><LoaderCircle className="spin" size={18} /> {progress}</> : <><Video size={22} /><b>{tx(locale, "Choose a process video", "작업 영상 고르기")}</b><small>{tx(locale, "MP4, WebM or MOV · up to 50MB · the cover frame is made for you", "MP4 · WebM · MOV · 50MB까지 · 표지 장면은 자동으로 만들어요")}</small></>}</button>}
        {videoUrl && <button type="button" className="studio-remove" onClick={() => { setVideoUrl(""); setCoverUrl(""); }} aria-label={tx(locale, "Remove video", "영상 빼기")}><X size={14} /></button>}
        <input ref={videoInput} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" hidden onChange={(event) => { void pickVideo(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      </div> : <div className="studio-photos">
        {photos.map((photo, index) => <figure key={photo}><img src={photo} alt="" /><button type="button" onClick={() => setPhotos(photos.filter((_, at) => at !== index))} aria-label={tx(locale, `Remove photo ${index + 1}`, `${index + 1}번째 사진 빼기`)}><X size={12} /></button>{index === 0 && <figcaption>{tx(locale, "Cover", "표지")}</figcaption>}</figure>)}
        {photos.length < studioMaxPhotos && <button type="button" className="studio-photos-add" disabled={uploading} onClick={() => photoInput.current?.click()}>{uploading ? <><LoaderCircle className="spin" size={16} /> {progress}</> : <><ImagePlus size={18} /><span>{tx(locale, `${photos.length} / ${studioMinPhotos} or more`, `${photos.length} / ${studioMinPhotos}장 이상`)}</span></>}</button>}
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(event) => { void pickPhotos(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
      </div>}
    </div>
    <div className="programs-form-fields">
      <span className="programs-kicker">{tx(locale, "Open studio", "오픈 스튜디오")}</span>
      <label>{tx(locale, "What's on the bench", "지금 만들고 있는 것")}<input value={title} maxLength={programLimits.title} onChange={(event) => setTitle(event.target.value)} placeholder={tx(locale, "e.g. Third layer of the blue series", "예: 파랑 연작, 세 번째 레이어")} /></label>
      <label>{tx(locale, "A note from the studio (optional)", "작업실 메모 (선택)")}<textarea value={note} rows={5} maxLength={programLimits.note} onChange={(event) => setNote(event.target.value)} /></label>
      {error && <p role="alert" className="programs-error">{error}</p>}
      <div className="programs-actions"><button type="button" className="button button-blue" disabled={busy || uploading} onClick={() => void submit()}>{busy ? tx(locale, "Sharing…", "올리는 중…") : tx(locale, "Share to the open studio", "오픈 스튜디오에 올리기")}</button><button type="button" className="button button-quiet" onClick={onClose}>{tx(locale, "Cancel", "취소")}</button></div>
    </div>
  </section>;
}
