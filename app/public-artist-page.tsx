"use client";

import { PortfolioShare } from "./components/portfolio-share";
import { MovingBanner } from "./components/moving-banner";
import { normalizeMovingBanner } from "./moving-banner";

import Link from "next/link";
import { ArrowUpRight, ExternalLink, Globe2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePublicArchive } from "./public-archive";
import { usePublishedExhibitions, usePublishedGalleries } from "./organizations";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { useLanguage } from "./i18n-provider";
import { tx } from "./i18n-shared";
import { db } from "./firebase-client";
import { followEngagementId, recordEngagement, setFollowEngagement } from "./engagements";
import { useAuth } from "./auth-provider";
import type { ArtistSiteWork, PublicProfile } from "./profile";
import { ArtistContact } from "./components/artist-contact";
import { UauSeal } from "./components/uau-seal";
import { ActivityLine, EditorPickStamp } from "./components/activity-marks";
import { splitEditorPicks } from "./community/activity-model";
import "./artist-growth.css";
import "./artist-pages.css";
import { getArtistSiteSections } from "./artist/site-config";
import { formatArtistCvDate, safeExternalUrl, sortArtistCvEntries } from "./artist/cv";

type Locale = "en" | "ko";

// A work needs a title and an image to be shown publicly.
export function publicWorks(profile: Pick<PublicProfile, "siteWorks">) {
  return (profile.siteWorks || []).filter((work) => work.title?.trim() && work.imageUrl?.trim());
}

function hasContact(profile: PublicProfile) {
  return Boolean(profile.contactPurposes?.length || profile.collaborationOpen);
}

// "Title, 2026" over "Medium · 100 × 80 cm"; empty lines are left out.
function WorkCaption({ work }: { work: ArtistSiteWork }) {
  const first = [work.title, work.year].filter(Boolean).join(", ");
  const second = [work.medium, work.dimensions].filter(Boolean).join(" · ");
  return <figcaption>{first && <span className="artist-caption-title">{first}</span>}{second && <span className="artist-caption-meta">{second}</span>}</figcaption>;
}

function workImage(work: ArtistSiteWork) {
  return work.displayImageUrl || work.imageUrl || "";
}

function HeroWork({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const work = publicWorks(profile)[0];
  const src = work ? workImage(work) : profile.siteCoverImageUrl;
  if (!src) return null;
  return <figure className="artist-hero"><img src={src} alt={work?.title || tx(locale, "Artist's cover image", "작가의 커버 이미지")} loading="eager" decoding="async" />{work && <WorkCaption work={work} />}</figure>;
}

function FollowButton({ slug, locale }: { slug: string; locale: Locale }) {
  const { user } = useAuth();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user || !db) { setFollowing(false); return; }
    let cancelled = false;
    // A missing record reads as "not following"; the rules refuse reads of absent documents.
    getDoc(doc(db, "engagement_events", followEngagementId(user.uid, slug))).then((snapshot) => { if (!cancelled) setFollowing(snapshot.data()?.active === true); }).catch(() => { if (!cancelled) setFollowing(false); });
    return () => { cancelled = true; };
  }, [slug, user]);
  if (!user) return <Link className="button button-outline" href="/login">{tx(locale, "Follow", "팔로우")}</Link>;
  async function toggle() {
    if (!user || busy) return;
    setBusy(true);
    const next = !following;
    setFollowing(next);
    try { await setFollowEngagement({ actorUid: user.uid, targetType: "artist", targetId: slug, active: next }); } catch { setFollowing(!next); }
    setBusy(false);
  }
  return <button type="button" className="button button-outline" aria-pressed={following} onClick={() => void toggle()} disabled={busy}>{following ? tx(locale, "Following", "팔로잉") : tx(locale, "Follow", "팔로우")}</button>;
}

function ArtistHead({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const place = [profile.basedInCity, profile.country].filter(Boolean).join(", ");
  const meta = [profile.practice, place].filter(Boolean).join(" · ");
  const marks = [
    profile.verificationStatus === "approved" ? tx(locale, "U.A.U crew verified", "U.A.U 크루 인증") : "",
    profile.foundingStatus === "founding" && profile.foundingNumber ? `Founding Artist No. ${String(profile.foundingNumber).padStart(3, "0")}` : "",
  ].filter(Boolean);
  const picks = splitEditorPicks(profile.editorPicks, new Date());
  return <header className="artist-head"><div className="artist-head-copy"><h1>{profile.artistName || profile.displayName}<UauSeal membership={profile.membership} size={40} locale={locale} className="is-header" /></h1>{meta && <p className="artist-head-meta">{meta}</p>}{marks.length > 0 && <p className="artist-head-marks">{marks.map((mark) => <span key={mark}>{mark}</span>)}</p>}{profile.activityMarks && <div className="artist-head-activity"><ActivityLine marks={profile.activityMarks} locale={locale} labels /></div>}{picks.history.length > 0 && <ul className="artist-head-picks">{picks.history.map((month) => <li key={month}><EditorPickStamp size={18} locale={locale} /><time dateTime={month}>{month.replace("-", ".")}</time><span>{tx(locale, "U.A.U editor pick", "U.A.U 에디터 픽")}</span></li>)}</ul>}</div><div className="artist-head-actions">{picks.current && <span className="artist-head-stamp"><EditorPickStamp month={picks.current} size={56} locale={locale} /></span>}<FollowButton slug={profile.slug} locale={locale} />{hasContact(profile) && <a className="button button-dark" href="#contact">{tx(locale, "Ask about a work", "작품 문의하기")}</a>}</div></header>;
}

// One row: a 160px label column and the content beside it.
function Row({ id, label, children, className = "" }: { id?: string; label: string; children: ReactNode; className?: string }) {
  return <section id={id} className={`ap-row ${className}`}><h2 className="ap-row-label">{label}</h2><div className="ap-row-body">{children}</div></section>;
}

function AboutRow({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const statement = profile.artistStatement?.trim();
  const bio = profile.bio?.trim();
  if (!statement && !bio && !profile.websiteUrl && !profile.artistAudioUrl) return null;
  return <Row id="about" label={tx(locale, "About", "소개")} className="artist-about">{(statement || bio) && <p className="artist-about-text">{statement || bio}</p>}{statement && bio && <p className="artist-about-text">{bio}</p>}{profile.websiteUrl && <a className="artist-about-link" href={profile.websiteUrl} target="_blank" rel="noreferrer"><Globe2 size={15} /> {tx(locale, "Website", "웹사이트")}</a>}{profile.artistAudioUrl && <audio className="ap-audio-guide" controls preload="none" src={profile.artistAudioUrl} aria-label={tx(locale, "Artist audio introduction", "작가 오디오 소개")} />}</Row>;
}

function WorksRow({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const works = publicWorks(profile);
  if (!works.length) return null;
  return <Row id="works" label={tx(locale, "Works", "작품")}><div className="artist-work-masonry">{works.map((work) => <Link key={work.id} className="artist-work" href={`/works/${encodeURIComponent(`${profile.slug}~${work.id}`)}`}><figure><img src={workImage(work)} srcSet={work.thumbnailImageUrl && work.displayImageUrl && work.thumbnailImageWidth && work.displayImageWidth && work.thumbnailImageWidth !== work.displayImageWidth ? `${work.thumbnailImageUrl} ${work.thumbnailImageWidth}w, ${work.displayImageUrl} ${work.displayImageWidth}w` : undefined} sizes="(max-width: 700px) 50vw, 300px" alt={work.title} loading="lazy" decoding="async" /><WorkCaption work={work} /></figure></Link>)}</div></Row>;
}

type ExhibitionLine = { key: string; year: string; title: string; place: string; href?: string; external?: string };

// The artist's own CV entries and exhibitions recorded on U.A.U share one list, newest first.
function ExhibitionsRow({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const { exhibitions } = usePublishedExhibitions();
  const { galleries } = usePublishedGalleries();
  const sections = getArtistSiteSections(profile);
  const ownRecords = sections.includes("exhibitions") || sections.includes("cv");
  const recorded: ExhibitionLine[] = exhibitions.filter((item) => item.kind !== "opencall" && item.artistSlugs.includes(profile.slug)).map((item) => ({ key: `uau-${item.id}`, year: (item.startDate || item.year || "").slice(0, 4), title: item.title, place: galleries.find((gallery) => gallery.id === item.galleryId)?.name || "", href: `/exhibitions/${encodeURIComponent(item.id)}` }));
  const own: ExhibitionLine[] = ownRecords ? sortArtistCvEntries((profile.siteExhibitions || []).filter((entry) => entry.category !== "education" && entry.category !== "residency")).map((entry) => ({ key: entry.id, year: (formatArtistCvDate(entry) || "").slice(0, 4), title: entry.title, place: [entry.venue, ...(entry.city || entry.country ? [entry.city, entry.country] : [entry.location])].filter(Boolean).join(", "), external: safeExternalUrl(entry.externalUrl) })) : [];
  const lines = [...recorded, ...own].sort((a, b) => b.year.localeCompare(a.year));
  const legacy = ownRecords ? profile.artistCv?.trim() : "";
  if (!lines.length && !legacy) return null;
  return <Row id="exhibitions" label={tx(locale, "Exhibitions", "전시")}>{lines.length > 0 && <ul className="artist-exhibitions">{lines.map((line) => <li key={line.key}><span className="artist-exhibition-year">{line.year}</span><span className="artist-exhibition-title">{line.href ? <Link className="artist-exhibition-link" href={line.href}>{line.title}</Link> : line.title}{line.external && <a href={line.external} target="_blank" rel="noopener noreferrer" aria-label={tx(locale, `Open link for ${line.title}`, `${line.title} 링크 새 창에서 열기`)}><ExternalLink size={13} /></a>}</span>{line.place && <span className="artist-exhibition-place">{line.place}</span>}</li>)}</ul>}{!lines.length && legacy && <p className="artist-about-text">{legacy}</p>}</Row>;
}

function StudioArchiveRow({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const entries = profile.siteArchive || [];
  if (!getArtistSiteSections(profile).includes("studioArchive") || !entries.length) return null;
  return <Row id="studioArchive" label={tx(locale, "Studio archive", "작업 아카이브")}><div className="artist-notes">{entries.map((entry) => <article key={entry.id}>{entry.videoUrl && <video src={entry.videoUrl} controls playsInline preload="metadata" aria-label={entry.title || tx(locale, "Studio process video", "작업 과정 영상")} />}{entry.imageUrl && <img src={entry.imageUrl} alt="" loading="lazy" />}{entry.title && <h3>{entry.title}</h3>}{entry.note && <p>{entry.note}</p>}</article>)}</div></Row>;
}

function InspirationRow({ profile, locale }: { profile: PublicProfile; locale: Locale }) {
  const items = profile.siteInspirations || [];
  if (!getArtistSiteSections(profile).includes("inspiration") || !items.length) return null;
  return <Row id="inspiration" label={tx(locale, "Influences", "영감의 서재")}><div className="artist-notes">{items.map((item) => { const url = safeExternalUrl(item.url); return <article key={item.id}>{item.kind && <span className="artist-note-kind">{item.kind}</span>}<h3>{item.title}</h3>{item.creator && <p>{item.creator}</p>}{item.note && <p>{item.note}</p>}{url && <a href={url} target="_blank" rel="noreferrer">{tx(locale, "Visit source", "원본 보러가기")} <ArrowUpRight size={13} /></a>}</article>; })}</div></Row>;
}

function OtherArtistsRow({ currentSlug, locale }: { currentSlug: string; locale: Locale }) {
  const archive = usePublicArchive();
  const artists = archive.artists.filter((artist) => artist.slug !== currentSlug).slice(0, 5);
  if (!artists.length) return null;
  return <Row label={tx(locale, "More artists", "다른 아티스트")}><nav className="artist-others" aria-label={tx(locale, "More U.A.U artists", "다른 U.A.U 아티스트")}>{artists.map((artist) => <Link href={`/artist/${artist.slug}`} key={artist.slug}><strong>{artist.artistName || artist.displayName}</strong>{[artist.practice, artist.basedInCity].filter(Boolean).length > 0 && <span>{[artist.practice, artist.basedInCity].filter(Boolean).join(" · ")}</span>}</Link>)}</nav></Row>;
}

export function PublicArtistPage({ slug, initialProfile = null }: { slug: string; initialProfile?: PublicProfile | null }) {
  const { locale } = useLanguage();
  const { user } = useAuth();
  // The server-rendered profile shows immediately; the live snapshot then keeps it current.
  const [profile, setProfile] = useState<PublicProfile | null>(initialProfile);
  const [loading, setLoading] = useState(!initialProfile);
  const [error, setError] = useState(false);
  const [adminAccess, setAdminAccess] = useState(false);
  const [adminAccessChecked, setAdminAccessChecked] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const recordedView = useRef(false);

  useEffect(() => {
    if (!user || !db) {
      setAdminAccess(false);
      setAdminAccessChecked(true);
      return;
    }
    setAdminAccessChecked(false);
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => {
      const data = snapshot.data();
      setAdminAccess(snapshot.exists() && data?.active === true && ["super_admin", "editor", "curator", "support", "finance", "moderator"].includes(String(data?.role)));
      setAdminAccessChecked(true);
    }, () => { setAdminAccess(false); setAdminAccessChecked(true); });
  }, [user]);

  useEffect(() => {
    if (!db) {
      setLoading(false);
      setError(true);
      return;
    }
    if (!adminAccessChecked) return;
    if (!initialProfile) setLoading(true);
    return onSnapshot(doc(db, "public_profiles", slug), (snapshot) => {
      const next = snapshot.exists() ? ({ ...snapshot.data(), slug } as PublicProfile) : null;
      const canView = Boolean(next && !next.isDemonstration && (next.published || adminAccess));
      setProfile(canView ? next : null);
      setPreviewOnly(Boolean(canView && next && !next.published));
      setError(!canView);
      setLoading(false);
    }, () => {
      // Keep the server-rendered profile if the live listener fails.
      setProfile(initialProfile);
      setPreviewOnly(false);
      setError(!initialProfile);
      setLoading(false);
    });
  }, [adminAccess, adminAccessChecked, initialProfile, slug]);

  useEffect(() => {
    if (!user || !profile || previewOnly || recordedView.current) return;
    recordedView.current = true;
    void recordEngagement({ actorUid: user.uid, action: "view", targetType: "artist", targetId: slug, source: "public-artist-page" });
  }, [previewOnly, profile, slug, user]);

  if (loading && !profile) return <main className="public-artist-page"><div className="public-page-loading">{tx(locale, "Opening the artist's room…", "아티스트의 공간을 여는 중…")}</div></main>;
  if (error || !profile) return <main className="public-artist-page"><div className="public-page-private"><span>u.a.u</span><h1>{tx(locale, "This room is not open yet.", "아직 열리지 않은 공간입니다.")}</h1><p>{tx(locale, "The artist is still shaping this page. Come back when the door is open.", "아티스트가 아직 페이지를 다듬고 있습니다. 문이 열리면 다시 찾아와 주세요.")}</p><Link className="button button-blue" href="/artists">{tx(locale, "Explore artists", "아티스트 둘러보기")} <ArrowUpRight size={16} /></Link></div></main>;

  return <ArtistProfileView profile={profile} locale={locale} previewOnly={previewOnly}/>;
}

export function ArtistProfileView({ profile, locale, previewOnly = false }: { profile: PublicProfile; locale: "en" | "ko"; previewOnly?: boolean }) {
  const banner = normalizeMovingBanner(profile.movingBanner);
  const bannerAt = (placement: string) => banner.placement === placement ? <MovingBanner value={banner} locale={locale} /> : null;
  return <main className="artist-profile ap-profile">
    {previewOnly && <div className="ap-admin-preview" role="status">{tx(locale, "Draft preview · changes have not been saved", "초안 미리보기 · 아직 저장하지 않은 변경사항입니다")} <Link href="/admin/artists">{tx(locale, "Edit profile", "프로필 수정")} <ArrowUpRight size={13} /></Link></div>}
    <HeroWork profile={profile} locale={locale} />
    <div className="page-wrap artist-profile-body">
      <ArtistHead profile={profile} locale={locale} />
      {bannerAt("hero")}
      <AboutRow profile={profile} locale={locale} />
      {bannerAt("about")}
      <WorksRow profile={profile} locale={locale} />
      {bannerAt("works")}
      <ExhibitionsRow profile={profile} locale={locale} />
      <StudioArchiveRow profile={profile} locale={locale} />
      <InspirationRow profile={profile} locale={locale} />
      {bannerAt("contact")}
      {hasContact(profile) && <Row id="contact" label={tx(locale, "Contact", "문의")} className="ap-contact-row"><ArtistContact profile={profile} locale={locale} /></Row>}
      {!previewOnly && <>
        <Row label={tx(locale, "Share", "공유")} className="artist-share-row"><PortfolioShare slug={profile.slug} locale={locale} /></Row>
        <OtherArtistsRow currentSlug={profile.slug} locale={locale} />
      </>}
    </div>
  </main>;
}
