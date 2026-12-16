"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, getDocs, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { ArrowLeft, Check, ShieldCheck, X } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { firestoreValues } from "../../firestore-values";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import type { ArtistSiteExhibition, UauUserProfile } from "../../profile";
import { mergeArtFairs, normalizeFairName, type ArtFair } from "../../artist/art-fairs";
import { formatCvLine } from "../../artist/cv-document";
import "../../dashboard/start/start-wizard.css";

const reviewerRoles = ["super_admin", "moderator", "support"];
const adminRoles = ["super_admin", "editor", "curator", "support", "finance", "moderator"];
type Artist = UauUserProfile & { uid: string };

// Review requests, fair add requests and invitation checks from the artist
// profile wizard. Every admin can look; reviewers can act.
export function IntakeAdmin() {
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const { user, loading } = useAuth();
  const [role, setRole] = useState<string>("checking");
  const [artists, setArtists] = useState<Artist[]>([]);
  const [fairs, setFairs] = useState<ArtFair[]>(() => mergeArtFairs([]));
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const canAct = reviewerRoles.includes(role);

  useEffect(() => {
    if (!user || !db) { setRole(loading ? "checking" : "none"); return; }
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => setRole(snapshot.exists() && snapshot.data()?.active === true && adminRoles.includes(String(snapshot.data()?.role)) ? String(snapshot.data()?.role) : "none"), () => setRole("none"));
  }, [user, loading]);

  async function load() {
    if (!db) return;
    const snapshot = await getDocs(query(collection(db, "users"), where("accountType", "==", "artist")));
    setArtists(snapshot.docs.map((item) => ({ ...(item.data() as UauUserProfile), uid: item.id })));
  }

  useEffect(() => {
    if (role === "checking" || role === "none" || !db) return;
    void load();
    return onSnapshot(collection(db, "art_fairs"), (snapshot) => setFairs(mergeArtFairs(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as ArtFair))), () => undefined);
  }, [role]);

  const requests = useMemo(() => artists.filter((artist) => artist.artistIntake?.reviewRequestedAt).sort((a, b) => String(b.artistIntake?.reviewRequestedAt).localeCompare(String(a.artistIntake?.reviewRequestedAt))), [artists]);
  const fairRequests = useMemo(() => {
    const groups = new Map<string, { name: string; items: { artist: Artist; record: ArtistSiteExhibition }[] }>();
    for (const artist of artists) for (const record of artist.siteExhibitions || []) if (record.category === "art-fair" && record.fairRequested) {
      const key = normalizeFairName(record.title);
      const group = groups.get(key) || { name: record.title, items: [] };
      group.items.push({ artist, record });
      groups.set(key, group);
    }
    return Array.from(groups.entries());
  }, [artists]);
  const invitations = useMemo(() => artists.flatMap((artist) => (artist.siteExhibitions || []).filter((record) => record.galleryConfirmation === "requested").map((record) => ({ artist, record }))), [artists]);

  // Rewrites one artist's records on the private profile and, when it exists, the public page.
  async function rewriteRecords(artist: Artist, change: (record: ArtistSiteExhibition) => ArtistSiteExhibition) {
    if (!db) return;
    const records = (artist.siteExhibitions || []).map(change);
    await setDoc(doc(db, "users", artist.uid), firestoreValues({ siteExhibitions: records }), { merge: true });
    if (artist.publicSlug) {
      const publicRef = doc(db, "public_profiles", artist.publicSlug);
      const snapshot = await getDoc(publicRef);
      if (snapshot.exists() && snapshot.data().ownerUid === artist.uid) await setDoc(publicRef, firestoreValues({ siteExhibitions: records }), { merge: true });
    }
  }

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label); setMessage("");
    try { await work(); await load(); setMessage(t("반영했어요.", "Done.")); }
    catch (error) { setMessage(error instanceof Error ? error.message : t("반영하지 못했어요.", "Could not apply.")); }
    finally { setBusy(""); }
  }

  // Gives every artist who typed this fair name the official name and id.
  async function applyFair(key: string, fair: ArtFair, create: boolean) {
    const group = fairRequests.find(([groupKey]) => groupKey === key)?.[1];
    if (!group || !db) return;
    if (create) await setDoc(doc(db, "art_fairs", fair.id), firestoreValues({ ko: fair.ko, en: fair.en, short: fair.short || undefined, city: fair.city, aliases: [group.name] }));
    const owners = new Map(group.items.map((item) => [item.artist.uid, item.artist]));
    for (const artist of Array.from(owners.values())) await rewriteRecords(artist, (record) => {
      if (!(record.category === "art-fair" && record.fairRequested && normalizeFairName(record.title) === key)) return record;
      const next = { ...record, title: fair.en, fairId: fair.id };
      delete next.fairRequested;
      return next;
    });
  }

  async function decideInvitation(artist: Artist, id: string, accept: boolean) {
    await rewriteRecords(artist, (record) => {
      if (record.id !== id) return record;
      const next = { ...record, invitational: accept, galleryConfirmation: accept ? "confirmed" as const : undefined };
      if (!accept) delete next.galleryConfirmation;
      return next;
    });
  }

  async function markVerified(artist: Artist) {
    if (!db) return;
    await setDoc(doc(db, "users", artist.uid), { artistIntake: { verification: "verified" } }, { merge: true });
  }

  if (role === "checking") return <main className="admin-page"><div className="auth-guard">{t("관리자 권한을 확인하고 있습니다…", "Checking administrator access…")}</div></main>;
  if (role === "none") return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{t("관리자 전용입니다.", "Admins only.")}</h1><Link className="button button-quiet" href="/admin">{t("관리자 홈으로", "Back to admin")}</Link></div></main>;

  return <main className="admin-page"><div className="admin-wrap"><aside className="admin-nav"><span className="dash-label">{t("관리자 / UNFRAME", "Admin / UNFRAME")}</span><Link href="/admin"><ArrowLeft size={15} />{t("관리자 개요", "Admin overview")}</Link><a href="#reviews">{t("심사 요청", "Review requests")} <b>{requests.length}</b></a><a href="#fairs">{t("페어 추가 요청", "Fair requests")} <b>{fairRequests.length}</b></a><a href="#invitations">{t("초대 개인전 확인", "Invitation checks")} <b>{invitations.length}</b></a></aside>
    <section className="admin-main start-wizard">
      <h1>{t("작가 프로필 요청", "Artist profile requests")}</h1>
      {!canAct && <p className="start-note">{t("볼 수만 있어요. 반영은 super_admin, moderator, support 역할만 할 수 있어요.", "View only. Reviewers (super_admin, moderator, support) can act.")}</p>}
      {message && <p className="start-note" role="status">{message}</p>}

      <h2 id="reviews">{t("심사 요청", "Review requests")}</h2>
      {requests.length === 0 ? <p className="start-note">{t("아직 없어요.", "None yet.")}</p> : <ul className="start-list">{requests.map((artist) => {
        const intake = artist.artistIntake || {};
        return <li key={artist.uid}><div>
          <b>{intake.legalNameKo || intake.legalNameEn || artist.displayName}{intake.legalNameEn ? ` · ${intake.legalNameEn}` : ""}{intake.useStageName ? ` — ${t("예명", "stage name")} ${[intake.stageNameKo, intake.stageNameEn].filter(Boolean).join(" · ")}` : ""}</b>
          <small>{[intake.birthYear && t(`${intake.birthYear}년생`, `b. ${intake.birthYear}`), intake.phone, artist.email, intake.instagram && `@${intake.instagram}${intake.instagramPublic === false ? t(" (비공개)", " (private)") : ""}`, intake.website && `${intake.website}${intake.websitePublic === false ? t(" (비공개)", " (private)") : ""}`].filter(Boolean).join(" · ")}</small><br />
          <small>{intake.verification === "overseas" ? t("해외 작가 · 이메일과 인스타그램으로 확인", "Overseas · check by email and Instagram") : intake.verification === "verified" ? t("본인 확인됨", "Identity checked") : t("휴대폰 인증 대기 (아직 연결 전)", "Waiting for the phone check (not connected yet)")} · {t("요청", "requested")} {String(intake.reviewRequestedAt).slice(0, 10)} · {(artist.siteWorks || []).length}{t("점", " works")} · {intake.portfolioUrl && <a href={intake.portfolioUrl} target="_blank" rel="noreferrer">{t("포트폴리오", "Portfolio")}</a>}{artist.publicSlug && <> · <Link href={`/admin/artists/${artist.publicSlug}`}>{t("프로필 관리", "Manage profile")}</Link></>}</small>
        </div>{canAct && intake.verification !== "verified" && <button type="button" className="button" disabled={Boolean(busy)} onClick={() => void run(`v-${artist.uid}`, () => markVerified(artist))}><Check size={14} /> {t("본인 확인함", "Mark checked")}</button>}</li>;
      })}</ul>}

      <h2 id="fairs">{t("페어 추가 요청", "Fair add requests")}</h2>
      {fairRequests.length === 0 ? <p className="start-note">{t("아직 없어요.", "None yet.")}</p> : fairRequests.map(([key, group]) => <FairRequest key={key} t={t} name={group.name} count={new Set(group.items.map((item) => item.artist.uid)).size} fairs={fairs} canAct={canAct} busy={Boolean(busy)} onApply={(fair, create) => void run(`f-${key}`, () => applyFair(key, fair, create))} />)}

      <h2 id="invitations">{t("초대 개인전 확인", "Invitation checks")}</h2>
      {invitations.length === 0 ? <p className="start-note">{t("아직 없어요.", "None yet.")}</p> : <ul className="start-list">{invitations.map(({ artist, record }) => <li key={`${artist.uid}-${record.id}`}><div><b>{record.year} · {formatCvLine(record, { language: "ko" })}</b><small>{artist.artistIntake?.legalNameKo || artist.displayName} · {t("초대한 갤러리", "Inviting gallery")}: {record.invitedBy || "—"}</small></div>{canAct && <><button type="button" className="button button-blue" disabled={Boolean(busy)} onClick={() => void run(`i-${record.id}`, () => decideInvitation(artist, record.id, true))}><Check size={14} /> {t("인정", "Confirm")}</button><button type="button" className="button" disabled={Boolean(busy)} onClick={() => void run(`i-${record.id}`, () => decideInvitation(artist, record.id, false))}><X size={14} /> {t("반려", "Decline")}</button></>}</li>)}</ul>}
    </section></div></main>;
}

function FairRequest({ t, name, count, fairs, canAct, busy, onApply }: { t: (ko: string, en: string) => string; name: string; count: number; fairs: ArtFair[]; canAct: boolean; busy: boolean; onApply: (fair: ArtFair, create: boolean) => void }) {
  const [mode, setMode] = useState<"new" | "merge">("new");
  const [ko, setKo] = useState(name);
  const [en, setEn] = useState(name);
  const [short, setShort] = useState("");
  const [city, setCity] = useState("");
  const [target, setTarget] = useState("");
  const id = normalizeFairName(en).replace(/[^a-z0-9]+/g, "-") || `fair-${Date.now()}`;
  const ready = mode === "new" ? Boolean(ko.trim() && en.trim() && city.trim()) : Boolean(target);
  return <div className="start-card">
    <p><b>{name}</b> · {t(`작가 ${count}명이 적었어요`, `typed by ${count} artist(s)`)}</p>
    {canAct && <div className="start-grid">
      <fieldset className="start-seg wide"><label><input type="radio" checked={mode === "new"} onChange={() => setMode("new")} />{t("새 페어로 등록", "Add as a new fair")}</label><label><input type="radio" checked={mode === "merge"} onChange={() => setMode("merge")} />{t("기존 페어에 합치기", "Merge into a listed fair")}</label></fieldset>
      {mode === "new" ? <>
        <div className="start-field"><label>{t("공식 이름 (국문)", "Official name (Korean)")}</label><input value={ko} onChange={(event) => setKo(event.target.value)} /></div>
        <div className="start-field"><label>{t("공식 이름 (영문)", "Official name (English)")}</label><input value={en} onChange={(event) => setEn(event.target.value)} /></div>
        <div className="start-field"><label>{t("약칭 (선택)", "Short name (optional)")}</label><input value={short} onChange={(event) => setShort(event.target.value)} /></div>
        <div className="start-field"><label>{t("도시, 나라", "City, country")}</label><input value={city} onChange={(event) => setCity(event.target.value)} placeholder={t("서울, 한국", "Seoul, Korea")} /></div>
      </> : <div className="start-field wide"><label>{t("합칠 정식 페어", "Listed fair")}</label><select value={target} onChange={(event) => setTarget(event.target.value)}><option value="">—</option>{fairs.map((fair) => <option key={fair.id} value={fair.id}>{fair.ko} · {fair.en}</option>)}</select></div>}
      <div className="wide start-inline-actions"><button type="button" className="button button-blue" disabled={!ready || busy} onClick={() => mode === "new" ? onApply({ id, ko: ko.trim(), en: en.trim(), short: short.trim() || undefined, city: city.trim(), aliases: [] }, true) : onApply(fairs.find((fair) => fair.id === target)!, false)}>{t("반영하고 작가 기록 모두 바꾸기", "Apply to every artist's record")}</button></div>
    </div>}
  </div>;
}
