"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bookmark, Check, ChevronRight, CircleUserRound, Globe2, Menu, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./i18n-provider";
import { tx } from "./i18n-shared";
import { useAuth } from "./auth-provider";
import { useUserProfile } from "./profile";
import { setSavedEngagement } from "./engagements";
import { useSitePageContent } from "./site-page-content";
import { sanitizeRichText } from "./rich-text";
import { useSiteSettings } from "./site-settings";

export function Logo({ compact = false }: { compact?: boolean }) {
  return <Link href="/" className={compact ? "brand brand-compact" : "brand"} aria-label="u.a.u home"><img className="logo-image" src={compact ? "/assets/uau-logo-mark.png" : "/assets/uau-logo-lockup.png"} alt="u.a.u" /></Link>;
}

export function Nav() {
  const { locale, setLocale } = useLanguage();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  // The community link shows to artist accounts only; the page itself checks again.
  const { profile } = useUserProfile(user?.uid);
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const closeMenus = () => {
    setOpen(false);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  });
  const changeLocale = (nextLocale: "en" | "ko") => {
    setLocale(nextLocale);
    document.cookie = `uau-locale=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  };
  const accountLabel = user?.displayName || user?.email?.split("@")[0] || tx(locale, "My u.a.u", "My u.a.u");
  return <header ref={headerRef} className={open ? "site-header nav-dark" : "site-header"}><div className="nav-shell"><Logo /><nav id="main-navigation" className={open ? "nav-links nav-open" : "nav-links"} aria-label={tx(locale, "Main navigation", "주 메뉴")}>
    <Link href="/artists" onClick={closeMenus}>{tx(locale, "Artists", "아티스트")}</Link>
    <Link href="/works" onClick={closeMenus}>{tx(locale, "Works", "작품")}</Link>
    <Link href="/projects" onClick={closeMenus}>{tx(locale, "Exhibitions", "전시")}</Link>
    <Link href="/challenge" onClick={closeMenus}>{tx(locale, "Challenge", "챌린지")}</Link>
    {profile?.accountType === "artist" && <Link href="/community" onClick={closeMenus}>{tx(locale, "Community", "커뮤니티")}</Link>}
    <Link href="/about" onClick={closeMenus} aria-current={pathname === "/about" ? "page" : undefined}>About</Link>
    <Link className="nav-accent" href={user ? "/dashboard/profile" : "/join#portfolio"} onClick={closeMenus}>{tx(locale, user ? "My portfolio" : "Create a portfolio", user ? "내 포트폴리오" : "포트폴리오 만들기")} <ArrowUpRight size={14} /></Link>
  </nav><div className="nav-actions"><div className="language-switcher" aria-label={tx(locale, "Language", "언어") }><Globe2 size={15} aria-hidden="true" /><button type="button" className={locale === "en" ? "is-active" : ""} aria-pressed={locale === "en"} onClick={() => changeLocale("en")}>EN</button><span>/</span><button type="button" className={locale === "ko" ? "is-active" : ""} aria-pressed={locale === "ko"} onClick={() => changeLocale("ko")}>KR</button></div><Link className="icon-button" href="/works" aria-label={tx(locale, "Search works", "작품 검색")}><Search size={17} /></Link><Link className="account-link" href={user ? "/dashboard" : "/login"} aria-label={user ? tx(locale, "Open your dashboard", "대시보드 열기") : tx(locale, "Sign in", "로그인")}><CircleUserRound size={17} /><span>{loading ? tx(locale, "Checking", "확인 중") : user ? accountLabel : tx(locale, "Sign in", "로그인")}</span></Link><button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="main-navigation" aria-label={open ? tx(locale, "Close menu", "메뉴 닫기") : tx(locale, "Open menu", "메뉴 열기")}>{open ? <X size={20} /> : <Menu size={20} />}</button></div></div></header>;
}

export function Footer() {
  const { locale } = useLanguage();
  return <footer className="site-footer"><div><p>{tx(locale, <>Artist crew and portfolios<br />by UNFRAME.</>, <>UNFRAME의 아티스트 크루와<br />작가 포트폴리오.</>)}</p></div><div className="footer-links"><div><span>{tx(locale, "More", "더 보기")}</span><Link href="/connections">{tx(locale, "Connections", "연결")}</Link><Link href="/radar">U.A.U Radar</Link></div><div><span>{tx(locale, "Contact", "연락하기")}</span><a href="mailto:hello@uau.unframe.kr">hello@uau.unframe.kr</a></div></div><small>© 2026 u.a.u / UNFRAME ARTIST UNIT</small></footer>;
}

export function SectionHeading({ title, action, href = "#" }: { title: string; action?: string; href?: string }) {
  return <div className="section-heading"><h2>{title}</h2>{action && <Link href={href} className="text-link">{action} <ArrowUpRight size={14} /></Link>}</div>;
}

export function PageIntro({ className = "", split = false, bare = false, showActions = true }: { className?: string; split?: boolean; bare?: boolean; showActions?: boolean }) {
  const { locale } = useLanguage();
  const { content, pageId } = useSitePageContent();
  const localize = (value: { en: string; ko: string }) => value[locale];
  const editable = (key: "eyebrow" | "title" | "emphasis" | "description" | "primaryLabel" | "secondaryLabel") => ({
    "data-uau-editable": "true",
    "data-uau-edit-scope": "pageContent",
    "data-uau-edit-key": key,
    "data-uau-edit-language": locale,
    "data-uau-edit-page-id": pageId,
  });
  const rootClassName = [bare ? "" : "page-intro", split ? "split-intro" : "", className].filter(Boolean).join(" ");
  return <div className={rootClassName}><div><MetaLine><span {...editable("eyebrow")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.eyebrow)) }} /></MetaLine><h1><span className="site-copy-preline" {...editable("title")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.title)) }} /><br /><em><span className="site-copy-preline" {...editable("emphasis")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.emphasis)) }} /></em></h1></div><p {...editable("description")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.description)) }} />{showActions && <div className="page-intro-actions"><Link className="text-link" href={pageId === "artists" && content.primaryHref === "/artists" ? "#directory" : pageId === "works" && content.primaryHref === "/works" ? "#archive" : pageId === "projects" && content.primaryHref === "/projects" ? "#list" : content.primaryHref}>{<span {...editable("primaryLabel")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.primaryLabel)) }} />} <ArrowUpRight size={14} /></Link><Link className="text-link" href={content.secondaryHref}>{<span {...editable("secondaryLabel")} dangerouslySetInnerHTML={{ __html: sanitizeRichText(localize(content.secondaryLabel)) }} />} <ArrowUpRight size={14} /></Link></div>}</div>;
}

export function PageSection({ sectionId, children }: { sectionId: string; children: React.ReactNode }) {
  const { content, pageId } = useSitePageContent();
  if (content.hiddenSections.includes(sectionId)) return null;
  const order = content.sectionOrder.indexOf(sectionId);
  function announceFocus() {
    if (window.parent !== window) {
      window.parent.postMessage({ type: "uau-editor-section", pageId, sectionId }, window.location.origin);
    }
  }
  return <div className="page-editable-section" id={sectionId} data-page-section={sectionId} style={{ order: order < 0 ? 999 : order }} onMouseEnter={announceFocus} onFocusCapture={announceFocus}>{children}</div>;
}

export function BookmarkButton({ label = "Save", targetType, targetId }: { label?: string; targetType?: "artist" | "work" | "project" | "event" | "opportunity" | "thread"; targetId?: string }) {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);
  const saveText = label === "" ? "" : locale === "ko" ? (label === "Save" ? "저장" : label) : label;
  async function toggleSaved() {
    const next = !saved;
    setSaved(next);
    if (user && targetType && targetId) await setSavedEngagement({ actorUid: user.uid, targetType, targetId, active: next }).catch(() => setSaved(!next));
  }
  return <button className={saved ? "save-button saved" : "save-button"} onClick={() => void toggleSaved()} aria-pressed={saved} aria-label={saved ? tx(locale, "Remove from saved", "저장 목록에서 제거") : saveText}><Bookmark size={15} fill={saved ? "currentColor" : "none"} />{saved ? tx(locale, "Saved", "저장됨") : label === "" ? "" : saveText}</button>;
}

export function ArtImage({ className = "", position = "center", label = "Artwork image", loading = "lazy", src, thumbnailSrc, displayWidth, thumbnailWidth }: { className?: string; position?: string; label?: string; loading?: "eager" | "lazy"; src?: string; thumbnailSrc?: string; displayWidth?: number; thumbnailWidth?: number }) {
  const { settings } = useSiteSettings();
  const imageKey = "art-image:" + label.toLowerCase().replace(/[^a-z0-9가-힣]+/gi, "-").replace(/^-|-$/g, "");
  const resolvedSrc = settings.imageOverrides[imageKey] || src || "/assets/uau-hero.webp";
  return <div className={`art-image ${className}`}><img src={resolvedSrc} srcSet={!settings.imageOverrides[imageKey] && thumbnailSrc && displayWidth && thumbnailWidth && displayWidth !== thumbnailWidth ? `${thumbnailSrc} ${thumbnailWidth}w, ${resolvedSrc} ${displayWidth}w` : undefined} sizes="(max-width: 600px) 100vw, 50vw" alt={label} loading={loading} decoding="async" style={{ objectPosition: position }} data-uau-image-key={imageKey} /><span className="art-image-glow" /></div>;
}

export function MetaLine({ children }: { children: React.ReactNode }) { return <span className="meta-line">{children}</span>; }
export function StatusDot({ children }: { children: React.ReactNode }) { return <span className="status-dot"><i />{children}</span>; }
export function Breadcrumb({ current }: { current: string }) { return <div className="breadcrumb"><Link href="/">u.a.u</Link><ChevronRight size={14} /><span>{current}</span></div>; }
export function VerifiedMark({ compact = false }: { compact?: boolean }) { const { locale } = useLanguage(); return <span className={compact ? "verified-mark verified-compact" : "verified-mark"} title={tx(locale, "Verified u.a.u Artist", "u.a.u 인증 아티스트")}><Check size={compact ? 12 : 13} aria-hidden="true" />{!compact && <small>{tx(locale, "verified", "인증")}</small>}</span>; }
