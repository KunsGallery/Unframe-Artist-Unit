"use client";

import { LegalLinks } from "../legal/legal-links";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { useUserProfile } from "../profile";
import type { Mode } from "./home-stage";
import s from "./home-stage.module.css";

const logo = "/assets/uau-logo-lockup.png";

/** The main page's menu sits on the photo. Links and account rules match the site's `Nav`. */
export function HomeHeader({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  const { locale, setLocale } = useLanguage();
  const { user, loading } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const onPointer = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer); };
  }, [open]);
  const changeLocale = (next: "en" | "ko") => {
    setLocale(next);
    document.cookie = `uau-locale=${next}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  };
  const account = loading ? tx(locale, "Checking", "확인 중") : user ? user.displayName || user.email?.split("@")[0] || "My u.a.u" : tx(locale, "Sign in", "로그인");
  return <div className={`${s.top} ${s.pad}`} ref={ref}>
    <Link className={s.logo} href="/" aria-label={tx(locale, "u.a.u home", "u.a.u 홈")}><img src={logo} alt="UNFRAME ART UNION u.a.u" /></Link>
    <nav id="home-navigation" className={open ? `${s.nav} ${s.navOpen}` : s.nav} aria-label={tx(locale, "Main navigation", "주 메뉴")}>
      <Link href="/artists" onClick={close}>{tx(locale, "Artists", "아티스트")}</Link>
      <Link href="/works" onClick={close}>{tx(locale, "Works", "작품")}</Link>
      <Link href="/projects" onClick={close}>{tx(locale, "Exhibitions", "전시")}</Link>
      <Link href="/challenge" onClick={close}>{tx(locale, "Challenge", "챌린지")}</Link>
      {profile?.accountType === "artist" && <Link href="/community" onClick={close}>{tx(locale, "Community", "커뮤니티")}</Link>}
      <Link href="/about" onClick={close}>{tx(locale, "About U.A.U", "U.A.U 소개")}</Link>
      <Link className={s.mk} href={user ? "/dashboard/profile" : "/join#portfolio"} onClick={close}>{user ? tx(locale, "My portfolio", "내 포트폴리오") : tx(locale, "Create a portfolio", "포트폴리오 만들기")}</Link>
      <span className={s.lang} role="group" aria-label={tx(locale, "Language", "언어")}><button type="button" aria-pressed={locale === "en"} onClick={() => changeLocale("en")}>EN</button>/<button type="button" aria-pressed={locale === "ko"} onClick={() => changeLocale("ko")}>KR</button></span>
      <Link className={s.account} href={user ? "/dashboard" : "/login"} onClick={close}>{account}</Link>
      <span className={s.mode} role="group" aria-label={tx(locale, "Colour mode", "화면 모드")}><button type="button" aria-pressed={mode === "dark"} onClick={() => onMode("dark")}>{tx(locale, "Dark", "다크")}</button><button type="button" aria-pressed={mode === "light"} onClick={() => onMode("light")}>{tx(locale, "Light", "라이트")}</button></span>
    </nav>
    <button className={s.burger} type="button" aria-controls="home-navigation" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? tx(locale, "Close", "닫기") : tx(locale, "Menu", "메뉴")}</button>
  </div>;
}

export function HomeFooter() {
  const { locale } = useLanguage();
  return <footer className={`${s.foot} ${s.pad}`}><div className={s.in}>
    <div><img className={s.footLogo} src={logo} alt="UNFRAME ART UNION u.a.u" /><p>{tx(locale, <>Artist crew and portfolios<br />by UNFRAME.</>, <>UNFRAME의 아티스트 크루와<br />작가 포트폴리오.</>)}</p></div>
    <div><p className={s.footHead}>{tx(locale, "More", "더 보기")}</p><Link href="/connections">{tx(locale, "Connections", "연결")}</Link><Link href="/radar">U.A.U Radar</Link><LegalLinks locale={locale} /></div>
    <div><p className={s.footHead}>{tx(locale, "Contact", "연락하기")}</p><a href="mailto:hello@uau.unframe.kr">hello@uau.unframe.kr</a></div>
    <p className={s.copyright}>© 2026 u.a.u / UNFRAME ART UNION</p>
  </div></footer>;
}
