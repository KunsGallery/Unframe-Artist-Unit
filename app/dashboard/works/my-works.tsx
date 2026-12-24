"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { ArrowLeft, Plus } from "lucide-react";
import { formatWorkSize, hasWorkSize, withWorkSize, workProblems } from "../../artist/artist-intake";
import { useAuth } from "../../auth-provider";
import { emptyWork, WorkFields, workProblemText, type T } from "../../components/work-fields";
import { useWorkSale, type WorkSaleContext } from "../../components/work-sale-fields";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { saveArtistIntake, useUserProfile, type ArtistSiteWork } from "../../profile";
import { formatPrice, saleState } from "../../work-sale";
import { DashboardSidebar } from "../dashboard-sidebar";
import { RoomPreview } from "../../room-preview/room-preview";
import { db } from "../../firebase-client";
import { activeSealTier } from "../../membership-seal";
import "./my-works.css";

export function MyWorks({ initialEdit }: { initialEdit: string }) {
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const { user, loading: authLoading } = useAuth();
  const { profile, loading } = useUserProfile(user?.uid);
  const sale = useWorkSale(user?.uid, profile?.publicSlug);
  const [openId, setOpenId] = useState(initialEdit);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [paid, setPaid] = useState(false);

  // Paid membership lives on the public profile and is written only by reviewers.
  useEffect(() => {
    if (!db || !profile?.publicSlug) { setPaid(false); return; }
    return onSnapshot(doc(db, "public_profiles", profile.publicSlug), (snapshot) => setPaid(Boolean(activeSealTier(snapshot.data()?.membership))), () => setPaid(false));
  }, [profile?.publicSlug]);

  if (authLoading || (user && loading)) return <main className="dashboard-page"><p className="page-wrap">{t("작품을 여는 중…", "Opening your works…")}</p></main>;
  if (!user) return <main className="dashboard-page page-wrap my-works-signin"><p>{t("내 작품을 보려면 로그인해 주세요.", "Sign in to see your works.")}</p><Link className="button button-blue" href="/login?intent=portfolio">{t("로그인", "Sign in")}</Link></main>;
  const shell = (content: React.ReactNode) => <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="works" /><section className="dashboard-main my-works">{content}</section></div></main>;
  if (profile?.accountType !== "artist") return shell(<><h1>{t("내 작품", "My works")}</h1><p>{t("작가 계정에서 쓸 수 있어요.", "This page is for artist accounts.")}</p></>);

  const works = profile.siteWorks || [];
  const slug = profile.publicSlug;

  async function store(next: ArtistSiteWork[], done: string) {
    if (!user) return false;
    setBusy(true);
    setMessage(null);
    try {
      await saveArtistIntake(user.uid, slug, { siteWorks: next }, { siteWorks: next });
      setMessage({ ok: true, text: done });
      return true;
    } catch {
      setMessage({ ok: false, text: t("저장하지 못했어요. 다시 시도해 주세요.", "Not saved. Please try again.") });
      return false;
    } finally { setBusy(false); }
  }

  const close = () => { setOpenId(""); window.history.replaceState(null, "", "/dashboard/works"); window.scrollTo({ top: 0 }); };
  const open = (id: string) => { setMessage(null); setOpenId(id); window.scrollTo({ top: 0 }); };
  const editing = works.find((work) => work.id === openId);

  if (openId === "new" || editing) return shell(<WorkEditor paid={paid} key={openId} artist={profile.artistName || profile.displayName || ""} t={t} start={editing} works={works} uid={user.uid} sale={sale} locale={locale} busy={busy} error={message && !message.ok ? message.text : ""} onClose={close} onSave={async (work) => {
    const next = works.some((item) => item.id === work.id) ? works.map((item) => item.id === work.id ? work : item) : [...works, work];
    if (await store(next, t(`‘${work.title}’ 작품을 저장했어요.`, `Saved “${work.title}”.`))) close();
  }} />);

  async function remove(work: ArtistSiteWork) {
    const name = work.title || t("제목 없는 작품", "this untitled work");
    if (!window.confirm(t(`‘${name}’ 작품을 삭제할까요? 공개 페이지에서도 사라지고 되돌릴 수 없어요.`, `Delete “${name}”? It also leaves your public page and cannot be undone.`))) return;
    await store(works.filter((item) => item.id !== work.id), t("작품을 삭제했어요.", "Work deleted."));
  }

  return shell(<>
    <div className="my-works-head"><div><h1>{t("내 작품", "My works")}</h1><p>{t("작품을 등록하고 고치는 곳이에요. 공개 작가 페이지에는 이 순서대로 보여요.", "Add and edit your works here. Your public page shows them in this order.")}</p></div><button type="button" className="button button-blue" disabled={busy} onClick={() => open("new")}><Plus size={15} /> {t("작품 등록", "Add a work")}</button></div>
    {message && <p role="status" className={message.ok ? "my-works-message" : "my-works-message is-error"}>{message.text}</p>}
    {works.length === 0 ? <div className="my-works-empty"><p>{t("아직 등록한 작품이 없어요. 사진과 크기만 준비하면 바로 등록할 수 있어요.", "No works yet. Have a photo and the size ready to add your first.")}</p></div>
      : <ul className="my-works-list">{works.map((work) => <WorkRow key={work.id} work={work} t={t} sale={sale} busy={busy} onEdit={() => open(work.id)} onRemove={() => void remove(work)} />)}</ul>}
  </>);
}

function WorkRow({ work, t, sale, busy, onEdit, onRemove }: { work: ArtistSiteWork; t: T; sale: WorkSaleContext; busy: boolean; onEdit: () => void; onRemove: () => void }) {
  const sized = withWorkSize(work);
  const state = saleState(work, sale.decisions.find((item) => item.workId === work.id));
  const label = work.saleStatus === "sold" ? t("판매됨", "Sold") : work.saleStatus === "not-for-sale" ? t("비매품", "Not for sale")
    : { none: t("판매 신청 안 함", "Not requested"), requested: t("UNFRAME 확인 중", "Waiting for UNFRAME"), confirmed: t("판매 확인됨", "Confirmed for sale"), returned: t("다시 봐 주세요", "Needs a change") }[state];
  const image = work.thumbnailImageUrl || work.imageUrl;
  const name = work.title || t("제목 없음", "Untitled");
  return <li>
    <button type="button" className="my-works-open" onClick={onEdit} aria-label={t(`${name} 수정`, `Edit ${name}`)}>
      {image ? <img src={image} alt="" /> : <span className="my-works-thumb" />}
      <span><strong>{name}</strong><small>{[work.year, work.medium, formatWorkSize(sized) || work.dimensions].filter(Boolean).join(" · ")}</small>{!hasWorkSize(work) && <em>{hasWorkSize(sized) ? t("크기를 한 번 확인하고 저장해 주세요", "Check the size once and save") : t("크기가 없어요", "No size yet")}</em>}</span>
    </button>
    <span className={`my-works-state is-${state}`}>{label}{work.salePrice ? <small>{t(`${formatPrice(work.salePrice)}원`, `KRW ${formatPrice(work.salePrice)}`)}</small> : null}</span>
    <span className="my-works-actions">{state === "confirmed" && <Link className="button button-outline" href={`/dashboard/store-page?work=${encodeURIComponent(work.id)}`}>{t("상세페이지", "Store page")}</Link>}<button type="button" className="button button-outline" onClick={onEdit}>{t("수정", "Edit")}</button><button type="button" className="my-works-remove" disabled={busy} onClick={onRemove}>{t("삭제", "Delete")}</button></span>
  </li>;
}

function WorkEditor({ t, artist, paid, start, works, uid, sale, locale, busy, error, onClose, onSave }: { t: T; artist: string; paid: boolean; start?: ArtistSiteWork; works: ArtistSiteWork[]; uid: string; sale: WorkSaleContext; locale: "en" | "ko"; busy: boolean; error: string; onClose: () => void; onSave: (work: ArtistSiteWork) => void }) {
  const [draft, setDraft] = useState<ArtistSiteWork>(() => withWorkSize({ ...emptyWork(), ...start }));
  const [dirty, setDirty] = useState(false);
  const problems = workProblems(draft);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const leave = () => { if (!dirty || window.confirm(t("저장하지 않은 내용이 있어요. 나갈까요?", "You have unsaved changes. Leave anyway?"))) onClose(); };
  return <>
    <button type="button" className="my-works-back" onClick={leave}><ArrowLeft size={14} /> {t("내 작품", "My works")}</button>
    <h1>{start ? start.title || t("작품 수정", "Edit work") : t("작품 등록", "Add a work")}</h1>
    <div className="start-grid my-works-form"><WorkFields t={t} draft={draft} works={works} uid={uid} sale={sale} locale={locale} onChange={(patch) => { setDirty(true); setDraft((current) => ({ ...current, ...patch })); }} /></div>
    <RoomPreview work={draft} artist={artist} locale={locale} paid={paid} onPin={(roomScene) => { setDirty(true); setDraft((current) => ({ ...current, roomScene })); }} />
    <div className="my-works-save"><span role="status" className={error ? "is-error" : ""}>{error || workProblemText(problems, t)}</span><button type="button" className="button button-outline" disabled={busy} onClick={leave}>{t("취소", "Cancel")}</button><button type="button" className="button button-blue" disabled={busy || problems.length > 0} onClick={() => onSave({ ...draft, dimensions: formatWorkSize(draft) })}>{busy ? t("저장 중…", "Saving…") : t("저장", "Save")}</button></div>
  </>;
}
