"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Play } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { ArtImage } from "../components";
import { db } from "../firebase-client";
import { usePublishedWorks, workPath } from "../live-works";
import { tx, type Locale } from "../i18n-shared";
import { kstMonth } from "../community/activity-model";
import { buildHeroSlides, challengeSlides, pickSlugs, studioSlides, type HeroChallengeSlide, type HeroStudioSlide, type HeroWorkInput } from "../hero-slides";
import { featureIsFresh } from "../programs/programs-model";
import { ProgramStamp } from "../programs/programs-client";
import type { PublicProfile } from "../profile";
import { EditorPickStamp } from "./activity-marks";

/** Home hero: a slow rotation of up to eight frames. This month's editor picks, the featured work and the U.A.U introduction. */
export function HomeFeaturedWork({ locale }: { locale: Locale }) {
  const { works, loading, error } = usePublishedWorks();
  const picks = useEditorPicks();
  const programs = useProgramFeatures();
  const featured = works[0];
  const workInput = useMemo<HeroWorkInput | null>(() => featured ? { href: workPath(featured), title: featured.title, artistName: featured.artistName, artistSlug: featured.artistSlug, year: featured.year, image: { src: featured.displayImageUrl || featured.imageUrl || "", thumbnailSrc: featured.thumbnailImageUrl, displayWidth: featured.displayImageWidth, thumbnailWidth: featured.thumbnailImageWidth, label: featured.title } } : null,
    // Works are rebuilt on every archive render; key the frame on what it shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [featured?.artistSlug, featured?.id, featured?.title, featured?.artistName, featured?.year, featured?.displayImageUrl, featured?.imageUrl, featured?.thumbnailImageUrl]);
  const slides = useMemo(() => buildHeroSlides({ picks: picks.profiles, month: picks.month, work: workInput, challenge: programs.challenge, studio: programs.studio }), [picks.profiles, picks.month, workInput, programs.challenge, programs.studio]);
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [tick, setTick] = useState(0);
  const started = useRef(false);
  const ready = picks.ready && programs.ready && !loading;
  const index = Math.max(0, slides.findIndex((slide) => slide.key === currentKey));
  const total = slides.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  // Each visit starts on a random frame, so every frame gets the same share.
  useEffect(() => {
    if (!ready || started.current || total < 2) return;
    started.current = true;
    setCurrentKey(slides[Math.floor(Math.random() * total)].key);
  }, [ready, slides, total]);
  useEffect(() => {
    if (total < 2 || paused || reduceMotion) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      setCurrentKey((key) => { const at = Math.max(0, slides.findIndex((slide) => slide.key === key)); return slides[(at + 1) % slides.length].key; });
    }, 6000);
    return () => window.clearInterval(timer);
  }, [total, paused, reduceMotion, slides, tick]);

  const go = (step: number) => { setCurrentKey(slides[(index + step + total) % total].key); setTick((value) => value + 1); };
  const current = slides[index];
  const label = current.kind === "pick" ? tx(locale, "Editor pick", "에디터 픽") : current.kind === "challenge" ? tx(locale, "Theme challenge", "테마 챌린지") : current.kind === "studio" ? tx(locale, "Open studio", "오픈 스튜디오") : current.kind === "work" ? tx(locale, "Published work", "공개된 작품") : tx(locale, "A space for practices", "각자의 작업을 위한 공간");
  const count = (value: number) => String(value).padStart(2, "0");

  return <div className="hero-stage hero-rotator" role="region" aria-roledescription={tx(locale, "carousel", "슬라이드")} aria-label={tx(locale, "Featured on U.A.U", "U.A.U 소개 이미지")}
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false); }}
    onKeyDown={(event) => { if (total < 2) return; if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); } if (event.key === "ArrowRight") { event.preventDefault(); go(1); } }}>
    <div className="hero-stage-label"><span>{label}</span><span>{total > 1 ? `${count(index + 1)} / ${count(total)}` : "U.A.U"}</span></div>
    <div className="hero-rotator-frame" aria-live={paused || reduceMotion ? "polite" : "off"}>
      {slides.map((slide, at) => {
        const on = at === index;
        const shared = { className: `hero-slide hero-slide-${slide.kind}${on ? " is-on" : ""}`, "aria-hidden": !on, tabIndex: on ? 0 : -1, "aria-roledescription": tx(locale, "slide", "장"), "aria-label": `${count(at + 1)} / ${count(total)}` };
        if (slide.kind === "pick") return <Link key={slide.key} href={`/artist/${encodeURIComponent(slide.slug)}`} {...shared}>
          <ArtImage className="hero-slide-image" src={slide.image.src} thumbnailSrc={slide.image.thumbnailSrc} displayWidth={slide.image.displayWidth} thumbnailWidth={slide.image.thumbnailWidth} label={slide.image.label} loading={on ? "eager" : "lazy"} />
          <span className="home-visual-shade" />
          <span className="home-visual-index">{count(at + 1)} <i>—</i> U.A.U</span>
          <span className="hero-slide-stamp"><EditorPickStamp month={slide.month} size={76} locale={locale} /></span>
          <span className="home-visual-caption"><small className="hero-slide-kicker">{tx(locale, `Editor pick · ${slide.month.replace("-", ".")}`, `에디터 픽 · ${slide.month.replace("-", ".")}`)}</small><strong>{slide.artistName}</strong><small>{[slide.workTitle, slide.place].filter(Boolean).join(" · ")}</small></span>
          <span className="home-visual-link">{tx(locale, "Visit the artist", "작가 페이지 보기")} <ArrowUpRight size={16} /></span>
        </Link>;
        if (slide.kind === "challenge") return <Link key={slide.key} href={`/artist/${encodeURIComponent(slide.slug)}`} {...shared}>
          <ArtImage className="hero-slide-image" src={slide.image.src} thumbnailSrc={slide.image.thumbnailSrc} label={slide.image.label} loading={on ? "eager" : "lazy"} />
          <span className="home-visual-shade" />
          <span className="home-visual-index">{count(at + 1)} <i>—</i> U.A.U</span>
          <span className="hero-slide-stamp"><ProgramStamp word="DRAWN" line={slide.month.replace("-", ".")} size={76} label={tx(locale, "Drawn for the theme challenge", "테마 챌린지 추첨")} /></span>
          <span className="home-visual-caption"><small className="hero-slide-kicker">{tx(locale, `Theme challenge · ${slide.theme}`, `테마 챌린지 · ${slide.theme}`)}</small><strong>{slide.artistName}</strong><small>{slide.title}</small></span>
          <span className="home-visual-link">{tx(locale, "Visit the artist", "작가 페이지 보기")} <ArrowUpRight size={16} /></span>
        </Link>;
        if (slide.kind === "studio") return <Link key={slide.key} href="/open-studio" {...shared}>
          <ArtImage className="hero-slide-image" src={slide.image.src} label={slide.image.label} loading={on ? "eager" : "lazy"} />
          <span className="home-visual-shade" />
          <span className="home-visual-index">{count(at + 1)} <i>—</i> U.A.U</span>
          {slide.video && <span className="hero-slide-play" aria-hidden="true"><Play size={22} /></span>}
          <span className="hero-slide-stamp"><ProgramStamp word="STUDIO" line="OPEN" size={76} label={tx(locale, "Open studio pick", "오픈 스튜디오 추첨")} /></span>
          <span className="home-visual-caption"><small className="hero-slide-kicker">{tx(locale, "Open studio · this week", "오픈 스튜디오 · 이번 주")}</small><strong>{slide.artistName}</strong><small>{slide.title}</small></span>
          <span className="home-visual-link">{tx(locale, "See the process", "작업 과정 보기")} <ArrowUpRight size={16} /></span>
        </Link>;
        if (slide.kind === "work") return <Link key={slide.key} href={slide.href} {...shared}>
          <ArtImage className="hero-slide-image" src={slide.image.src} thumbnailSrc={slide.image.thumbnailSrc} displayWidth={slide.image.displayWidth} thumbnailWidth={slide.image.thumbnailWidth} label={slide.image.label} loading={on ? "eager" : "lazy"} />
          <span className="home-visual-shade" />
          <span className="home-visual-index">{count(at + 1)} <i>—</i> U.A.U</span>
          <span className="home-visual-caption"><strong>{slide.title}</strong><small>{[slide.artistName, slide.year].filter(Boolean).join(" · ")}</small></span>
          <span className="home-visual-link">{tx(locale, "View the work", "작품 보기")} <ArrowUpRight size={16} /></span>
        </Link>;
        return <Link key={slide.key} href="/portfolio-example" {...shared}>
          <img src="/assets/uau-hero.webp" alt={tx(locale, "Sculptural installation in a gallery", "갤러리 공간의 입체 설치 작업")} />
          <span className="home-visual-shade" />
          <span className="home-visual-caption"><strong>{loading ? tx(locale, "An archive taking shape.", "아카이브가 만들어지고 있습니다.") : error ? tx(locale, "The archive is taking a moment.", "아카이브를 잠시 불러오지 못했습니다.") : tx(locale, "Artist portfolios", "작가 포트폴리오")}</strong><small>{tx(locale, "ARTISTS · WORKS · CONNECTIONS", "아티스트 · 작품 · 연결")}</small></span>
          <span className="home-visual-index">{count(at + 1)} <i>—</i> U.A.U</span>
          <span className="home-visual-link">{tx(locale, "View a sample portfolio", "포트폴리오 예시 보기")} <ArrowUpRight size={16} /></span>
        </Link>;
      })}
    </div>
    {total > 1 && <div className="hero-rotator-controls">
      <div className="hero-rotator-dots">{slides.map((slide, at) => <button key={slide.key} type="button" className={at === index ? "is-on" : ""} aria-label={tx(locale, `Show frame ${at + 1}`, `${at + 1}번째 장 보기`)} aria-current={at === index ? "true" : undefined} onClick={() => { setCurrentKey(slide.key); setTick((value) => value + 1); }}><i className={slide.kind === "work" || slide.kind === "intro" ? "" : "is-pick"} /></button>)}</div>
      <div className="hero-rotator-arrows"><button type="button" onClick={() => go(-1)} aria-label={tx(locale, "Previous", "이전 장")}><ArrowLeft size={16} /></button><button type="button" onClick={() => go(1)} aria-label={tx(locale, "Next", "다음 장")}><ArrowRight size={16} /></button></div>
    </div>}
  </div>;
}

/** This month's editor picks, read from editor_picks/{YYYY-MM} (public) and each artist's public page. */
function useEditorPicks() {
  const [state, setState] = useState<{ month: string; profiles: PublicProfile[]; ready: boolean }>({ month: "", profiles: [], ready: false });
  useEffect(() => {
    const month = kstMonth(new Date());
    if (!db) { setState({ month, profiles: [], ready: true }); return; }
    let alive = true;
    void (async () => {
      try {
        const ledger = await getDoc(doc(db!, "editor_picks", month));
        const slugs = pickSlugs(ledger.exists() ? ledger.data() : null);
        const reads = await Promise.allSettled(slugs.map((slug) => getDoc(doc(db!, "public_profiles", slug))));
        const profiles = reads.flatMap((read) => read.status === "fulfilled" && read.value.exists() ? [{ ...read.value.data(), slug: read.value.id } as PublicProfile] : []);
        if (alive) setState({ month, profiles, ready: true });
      } catch {
        // No pick frame when the ledger can't be read; the rest of the hero still turns.
        if (alive) setState({ month, profiles: [], ready: true });
      }
    })();
    return () => { alive = false; };
  }, []);
  return state;
}

/** The latest confirmed challenge and open studio draws, shown while they are fresh. */
function useProgramFeatures() {
  const [state, setState] = useState<{ challenge: HeroChallengeSlide[]; studio: HeroStudioSlide[]; ready: boolean }>({ challenge: [], studio: [], ready: false });
  useEffect(() => {
    if (!db) { setState({ challenge: [], studio: [], ready: true }); return; }
    let alive = true;
    const fresh = (kind: "challenge" | "studio", data: Record<string, unknown> | undefined) => {
      const at = data?.confirmedAt as { toDate?: () => Date } | undefined;
      return data && featureIsFresh(kind, typeof at?.toDate === "function" ? at.toDate() : null, new Date()) ? data : null;
    };
    void Promise.allSettled([getDoc(doc(db, "program_feature", "challenge")), getDoc(doc(db, "program_feature", "studio"))]).then(([challenge, studio]) => {
      if (!alive) return;
      const read = (result: PromiseSettledResult<Awaited<ReturnType<typeof getDoc>>>) => result.status === "fulfilled" && result.value.exists() ? result.value.data() as Record<string, unknown> : undefined;
      setState({ challenge: challengeSlides(fresh("challenge", read(challenge))), studio: studioSlides(fresh("studio", read(studio))), ready: true });
    });
    return () => { alive = false; };
  }, []);
  return state;
}

export function HomeWorks({ locale }: { locale: Locale }) {
  const { works, loading, error } = usePublishedWorks();
  if (loading) return <p className="section-note">{tx(locale, "Opening works…", "작품을 불러오는 중…")}</p>;
  if (error) return <p role="alert" className="section-note">{tx(locale, "Works could not be loaded. Please try again.", "작품을 불러오지 못했습니다. 다시 시도해 주세요.")}</p>;
  if (!works.length) return <div className="empty-state"><h3>{tx(locale, "No published works yet.", "아직 공개된 작품이 없습니다.")}</h3><p>{tx(locale, "Meet the artists while their work archive grows.", "작품 아카이브가 채워지는 동안 아티스트를 만나보세요.")}</p><Link className="text-link" href="/artists">{tx(locale, "Artists", "아티스트")} <ArrowUpRight size={14} /></Link></div>;
  return <div className="works-grid">{works.slice(0, 3).map((work) => <Link href={workPath(work)} className="work-card" key={`${work.artistSlug}:${work.id}`}><ArtImage className="work-art" src={work.displayImageUrl || work.imageUrl} thumbnailSrc={work.thumbnailImageUrl} displayWidth={work.displayImageWidth} thumbnailWidth={work.thumbnailImageWidth} label={work.title} /><div className="work-info"><div><strong>{work.title}</strong><span>{work.artistName} · {work.year || ""}</span></div></div></Link>)}</div>;
}
