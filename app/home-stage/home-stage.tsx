"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";
import { PageSection } from "../components";
import { MemberSpotlight } from "../components/member-spotlight";
import { useLanguage } from "../i18n-provider";
import { tx, type Locale } from "../i18n-shared";
import { usePublishedWorks, workPath } from "../live-works";
import { monthLabel, weekLabel } from "../programs/programs-model";
import { SiteCopy } from "../site-content";
import { HomeFooter, HomeHeader } from "./chrome";
import { LogoDraw } from "./logo-draw";
import { flowLanes, flowMin, newestWorks, shortDay, type HomeNews, type HomeNotice, type NewsKind, type NewsStatus, type ScheduleDay } from "./model";
import { TiltArea } from "./thumb-tilt";
import { useHomeData, type HomeData } from "./use-home-data";
import s from "./home-stage.module.css";

export type Mode = "dark" | "light";
const modeKey = "uau-mode";
const heroImage = "/assets/uau-hero.webp";
// Runs before the first paint so a visitor who chose light never sees a dark flash.
const modeScript = `try{if(localStorage.getItem("${modeKey}")==="light")document.currentScript.parentElement.dataset.mode="light"}catch(e){}`;
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function HomeStage() {
  const { locale } = useLanguage();
  const data = useHomeData();
  const [mode, setMode] = useState<Mode>("dark");
  useBrowserLayoutEffect(() => {
    try { if (localStorage.getItem(modeKey) === "light") setMode("light"); } catch { /* storage is off: stay dark */ }
  }, []);
  const chooseMode = (next: Mode) => {
    setMode(next);
    try { localStorage.setItem(modeKey, next); } catch { /* the choice lasts for this visit */ }
  };

  return <div className={s.root} data-home-stage="" data-mode={mode} suppressHydrationWarning>
    <script dangerouslySetInnerHTML={{ __html: modeScript }} />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Noto+Serif+KR:wght@400;500&display=swap" />
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
    <header className={s.hero} id="top">
      <img className={s.heroImage} src={heroImage} alt={tx(locale, "Sculptural installation in a gallery: thin cloth draped over grey stone and a blue panel", "갤러리 공간에 놓인 입체 설치 작업. 회색 돌판과 파란 판 위로 얇은 천이 걸려 있다")} />
      <div className={s.sweep} aria-hidden="true" />
      <HomeHeader mode={mode} onMode={chooseMode} />
      <div className={`${s.cap} ${s.pad}`}>
        <div>
          <h1 className={s.heroTitle}><SiteCopy contentKey="home.portfolio.title" fallback={tx(locale, "An artist crew\nthat began in a gallery", "갤러리에서 시작한\n아티스트 크루")} /></h1>
          <p className={s.sub}><SiteCopy contentKey="home.portfolio.lede" fallback="" /></p>
          <div className={s.acts}><a className={s.actGo} href="#hub">{tx(locale, "See what's on", "지금 열린 소식 보기")}</a><Link className={s.actLine} href="/join#portfolio">{tx(locale, "Create a portfolio", "포트폴리오 만들기")}</Link></div>
        </div>
        <p className={s.capNote}>{tx(locale, <>A space for practices<br />UNFRAME, Insadong, Seoul</>, <>각자의 작업을 위한 공간<br />UNFRAME, 서울 인사동</>)}</p>
      </div>
    </header>
    {/* A div with the role: the site's Korean type rules for `main p` would override this page's sizes. */}
    <div role="main">
      <Entrances locale={locale} />
      <div className={s.sections}>
        <PageSection sectionId="hub"><Hub locale={locale} data={data} /></PageSection>
        <PageSection sectionId="week"><Week locale={locale} days={data.schedule} ready={data.ready} /></PageSection>
        <PageSection sectionId="programs"><Programs locale={locale} data={data} /></PageSection>
        <PageSection sectionId="works"><Works locale={locale} /></PageSection>
        <PageSection sectionId="member-spotlight"><MemberSpotlight locale={locale} /></PageSection>
        <PageSection sectionId="notices"><Notices locale={locale} notices={data.notices} /></PageSection>
        <PageSection sectionId="about"><About locale={locale} /></PageSection>
      </div>
    </div>
    <HomeFooter />
  </div>;
}

function Entrances({ locale }: { locale: Locale }) {
  const doors = [
    { href: "/join#portfolio", name: tx(locale, "Artists", "아티스트"), line: tx(locale, "Make a portfolio and apply to the crew", "포트폴리오를 만들고 크루에 지원해요"), go: tx(locale, "Create a portfolio", "포트폴리오 만들기") },
    { href: "/enter/gallery", name: tx(locale, "Galleries", "갤러리"), line: tx(locale, "Find artists and introduce your exhibitions", "작가를 찾고 우리 전시를 소개해요"), go: tx(locale, "Join as a gallery", "갤러리로 함께하기") },
    { href: "/works", name: tx(locale, "Collectors", "컬렉터"), line: tx(locale, "See new work and ask the artist", "새 작품을 보고 작가에게 문의해요"), go: tx(locale, "Browse works", "작품 둘러보기") },
    { href: "#week", name: tx(locale, "Art lovers", "아트러버"), line: tx(locale, "Follow exhibitions and studio news", "전시 일정과 작업실 소식을 봐요"), go: tx(locale, "This week", "이번 주 일정") },
  ];
  return <nav className={`${s.aud} ${s.pad}`} aria-label={tx(locale, "New here", "처음 오셨다면")}>
    {doors.map((door) => <Link key={door.name} href={door.href}><b>{door.name}</b><span>{door.line}</span><i>{door.go}</i></Link>)}
  </nav>;
}

const kindLabel = (locale: Locale, kind: NewsKind) => ({ ex: tx(locale, "Exhibition", "전시"), pj: tx(locale, "Project", "프로젝트"), os: tx(locale, "Open studio", "오픈 스튜디오"), nt: tx(locale, "Notice", "공지") })[kind];
const statusLabel = (locale: Locale, status: NewsStatus) => ({ now: tx(locale, "On now", "진행 중"), soon: tx(locale, "Upcoming", "예정"), new: tx(locale, "New", "새 소식"), open: tx(locale, "Open", "모집 중") })[status];

function Hub({ locale, data }: { locale: Locale; data: HomeData }) {
  const [pick, setPick] = useState<"all" | NewsKind>("all");
  const recruit: HomeNews = { key: "recruit", kind: "nt", status: "open", title: tx(locale, "Calling the first U.A.U artists", "U.A.U 첫 작가 모집"), by: "", place: "U.A.U", dates: "", intro: tx(locale, "Three works are enough to begin. The portfolio and crew review are free.", "대표작 세 점이면 시작할 수 있어요. 포트폴리오와 크루 심사는 무료예요."), href: "/recruit", images: ["/assets/home/floor.webp"] };
  const all = [...data.news, recruit];
  const kinds: ("all" | NewsKind)[] = ["all", "ex", "pj", "os", "nt"];
  const list = all.filter((item) => pick === "all" || item.kind === pick);
  const [first, ...rest] = list;
  return <section className={`${s.hub} ${s.pad}`}><div className={s.in}>
    <div className={s.hd}><h2>{tx(locale, "Now at U.A.U", "지금 U.A.U에서")}</h2><span>{tx(locale, "Exhibitions, projects, open studios and notices in one place", "진행 중인 전시, 프로젝트, 오픈 스튜디오, 공지를 한곳에")}</span></div>
    {!data.ready ? <p className={s.empty} role="status">{tx(locale, "Loading the latest…", "소식을 불러오고 있어요…")}</p> : <>
      <div className={s.chips} role="group" aria-label={tx(locale, "Choose a kind", "종류 고르기")}>{kinds.map((kind) => <button key={kind} type="button" aria-pressed={kind === pick} onClick={() => setPick(kind)}>{kind === "all" ? tx(locale, "All", "전체") : kindLabel(locale, kind)}<small>{all.filter((item) => kind === "all" || item.kind === kind).length}</small></button>)}</div>
      <TiltArea>
        {first ? <Feature key={first.key} item={first} locale={locale} /> : <p className={s.empty}>{tx(locale, "Nothing is open right now.", "지금 열려 있는 소식이 없어요.")}</p>}
        {rest.length > 0 && <div className={s.grid}>{rest.map((item) => <Link className={s.item} href={item.href} key={item.key}>
          {item.images[0] ? <div className={s.thumb} data-tilt={item.images[0]}><img src={item.images[0]} alt="" loading="lazy" /></div> : <div className={`${s.thumb} ${s.blank}`} aria-hidden="true" />}
          <span className={s.kind}>{kindLabel(locale, item.kind)}<em>{statusLabel(locale, item.status)}</em></span>
          <h3>{item.title}</h3>
          <p>{item.by && <>{item.by}<br /></>}{[item.place, item.dates].filter(Boolean).join(", ")}</p>
        </Link>)}</div>}
      </TiltArea>
      {data.partial && <p className={s.note} role="status">{tx(locale, "Some news couldn't be loaded. Please try again in a moment.", "일부 소식을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.")}</p>}
    </>}
  </div></section>;
}

/** Two or three photos take turns, five seconds each. One photo stays still. */
function Photos({ images, alt = "" }: { images: string[]; alt?: string }) {
  return <div className={s.photos}><img src={images[0]} alt={alt} />
    {images.length > 1 && <div className={s.cross} data-count={images.length} aria-hidden="true">{images.map((src) => <img key={src} src={src} alt="" />)}</div>}
  </div>;
}

function Feature({ item, locale }: { item: HomeNews; locale: Locale }) {
  return <div className={`${s.feat} ${item.images.length ? "" : s.featPlain}`}>
    {item.images.length > 0 && <Photos images={item.images} />}
    <div><span className={s.kind}>{kindLabel(locale, item.kind)}<em>{statusLabel(locale, item.status)}</em></span>
      <h3>{item.title}</h3>
      <p>{[item.by, item.place].filter(Boolean).join(", ")}{item.dates && <><br />{item.dates}</>}</p>
      {item.intro && <p className={s.intro}>{item.intro}</p>}
      <Link className={s.go} href={item.href}>{tx(locale, "Read more", "자세히 보기")}</Link></div>
  </div>;
}

function Week({ locale, days, ready }: { locale: Locale; days: ScheduleDay[]; ready: boolean }) {
  const format = (day: string) => {
    const at = new Date(`${day}T12:00:00+09:00`);
    const part = (options: Intl.DateTimeFormatOptions) => at.toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", { timeZone: "Asia/Seoul", ...options });
    return { number: String(Number(day.slice(8))), rest: `${part({ month: "long" })}, ${part({ weekday: "long" })}` };
  };
  return <section className={`${s.sch} ${s.pad}`}><div className={s.in}>
    <div className={s.hd}><h2>{tx(locale, "This week", "이번 주 일정")}</h2><Link href="/projects">{tx(locale, "All exhibitions", "전시 모두 보기")}</Link></div>
    <div className={s.days}>
      {days.map(({ day, items }) => <div className={s.day} key={day}><div className={s.dt}>{format(day).number}<span>{format(day).rest}</span></div>
        <ul>{items.map((item) => <li key={item.key}><span className={s.dayKind}>{item.kind === "opening" ? tx(locale, "Opens", "전시 시작") : tx(locale, "Guest Open Table", "초청 오픈테이블")}</span><Link href={item.href}>{item.title}</Link><span className={s.dayPlace}>{item.place}</span></li>)}</ul></div>)}
      {!days.length && <p className={s.empty} role="status">{ready ? tx(locale, "Nothing is scheduled for the rest of this week.", "이번 주에 남은 일정이 없어요.") : tx(locale, "Checking the schedule…", "일정을 확인하고 있어요…")}</p>}
    </div>
  </div></section>;
}

function Programs({ locale, data }: { locale: Locale; data: HomeData }) {
  const { challenge, drawn } = data;
  const drawnNames = drawn.map((slide) => slide.artistName).join(", ");
  const showChallenge = Boolean(challenge || drawn.length);
  return <div className={s.pad}><div className={`${s.in} ${s.duo} ${showChallenge ? "" : s.duoOne}`}>
    {showChallenge && <article>
      {drawn.length > 0 && <Photos images={drawn.map((slide) => slide.image.src)} alt={tx(locale, `Drawn works by ${drawnNames}`, `추첨으로 뽑힌 ${drawnNames} 작가의 작품`)} />}
      <div className={s.tx}><span className={s.kind}>{tx(locale, "Theme challenge", "이달의 챌린지")}</span>
        <h3>{challenge?.theme || drawn[0].theme || tx(locale, "The last theme", "지난 테마")}</h3>
        <p>{challenge ? challenge.prompt || tx(locale, "One theme a month, answered with one work.", "한 달에 한 주제, 작품 한 점으로 답해요.") : tx(locale, "The works drawn from the latest theme.", "지난 테마에서 추첨으로 뽑힌 작품이에요.")}</p>
        {drawn.length > 0 && <p className={s.drawn}>{tx(locale, `Drawn for ${monthLabel(drawn[0].month, "en")}: `, `${monthLabel(drawn[0].month)} 추첨 작가: `)}{drawn.map((slide, index) => <span key={slide.key}>{index > 0 && ", "}<Link href={`/artist/${encodeURIComponent(slide.slug)}`}>{slide.artistName}</Link></span>)}</p>}
        <Link className={s.go} href="/challenge">{challenge ? tx(locale, "Join the challenge", "챌린지 참여하기") : tx(locale, "See the challenge", "챌린지 보기")}</Link></div>
    </article>}
    <article>
      <Photos images={[data.studioCover || "/assets/home/paper.webp"]} />
      <div className={s.tx}><span className={s.kind}>{tx(locale, "Open studio", "오픈 스튜디오")}</span>
        <h3>{tx(locale, "Artists show the work in progress", "작업실을 여는 작가들")}</h3>
        <p>{tx(locale, "Process videos and photos from the bench. See how a work is made before it is finished.", "작가가 작업 영상과 과정 사진을 직접 올려요. 완성되기 전, 만드는 중인 작업을 볼 수 있어요.")}</p>
        <Link className={s.go} href="/open-studio">{tx(locale, "Visit open studio", "오픈 스튜디오 보기")}</Link></div>
    </article>
  </div></div>;
}

function Works({ locale }: { locale: Locale }) {
  const { works: published } = usePublishedWorks();
  const [now, setNow] = useState<{ title: string; artistName: string } | null>(null);
  const works = newestWorks(published);
  if (!works.length) return null;
  const image = (work: (typeof works)[number]) => work.thumbnailImageUrl || work.displayImageUrl || work.imageUrl;
  const head = <div className={s.hd}><h2>{tx(locale, "Newly published works", "새로 공개된 작품")}</h2><Link href="/works">{tx(locale, "All works", "작품 모두 보기")}</Link></div>;
  if (works.length < flowMin) return <section className={`${s.gal} ${s.pad}`}><div className={s.in}>{head}
    <div className={s.still}>{works.map((work) => <Link href={workPath(work)} key={`${work.artistSlug}:${work.id}`}><img src={image(work)} alt="" loading="lazy" /><b>{work.title}</b><span>{work.artistName}</span></Link>)}</div>
  </div></section>;
  return <section className={`${s.gal} ${s.pad}`}><div className={s.in}>{head}
    <div className={s.stage}>
      <div className={s.flow} onPointerLeave={() => setNow(null)} onBlur={() => setNow(null)}>
        {flowLanes(works).map((lane, at) => {
          const unique = new Set(lane).size;
          return <div className={s.lane} key={at}><div className={s.track} style={{ "--d": `${Math.round([84, 66, 100][at] * lane.length / 5)}s` } as React.CSSProperties}>
            {[...lane, ...lane].map((work, index) => <Link href={workPath(work)} key={index} aria-hidden={index >= unique || undefined} tabIndex={index >= unique ? -1 : undefined} onPointerEnter={() => setNow(work)} onFocus={() => setNow(work)}>
              <img src={image(work)} alt={`${work.title}, ${work.artistName}`} loading="lazy" /></Link>)}
          </div></div>;
        })}
      </div>
      {now && <p className={s.gnow}>{now.title}<span>{now.artistName}</span></p>}
    </div>
  </div></section>;
}

function noticeText(locale: Locale, notice: HomeNotice) {
  const { subject } = notice;
  switch (notice.kind) {
    case "recruit": return tx(locale, "We're looking for the first U.A.U artists", "U.A.U 첫 작가를 모집해요");
    case "opencall": return tx(locale, `UNFRAME open call: ${subject}`, `UNFRAME 오픈콜: ${subject}`);
    case "table": return tx(locale, `Applications are open: ${subject}`, `초청 오픈테이블 신청을 받아요: ${subject}`);
    case "challenge": return tx(locale, `This month's challenge: ${subject}`, `이달의 챌린지 주제는 ‘${subject}’예요`);
    case "challenge-draw": return tx(locale, `Theme challenge draw: ${subject}`, `테마 챌린지 추첨 결과: ${subject}`);
    case "studio-draw": return tx(locale, `Open studio draw: ${weekLabel(subject, "en")}`, `오픈 스튜디오 ${weekLabel(subject)} 추첨 결과`);
  }
}

function Notices({ locale, notices }: { locale: Locale; notices: HomeNotice[] }) {
  const status = { recruiting: tx(locale, "Open", "모집 중"), accepting: tx(locale, "Open", "신청 중"), open: tx(locale, "On now", "진행 중") };
  return <section className={`${s.notices} ${s.pad}`}><div className={`${s.in} ${s.nw}`}>
    <div className={s.hd}><h2>{tx(locale, "Notices", "공지")}</h2></div>
    <div className={s.notes}>{notices.length ? notices.map((notice) => <Link href={notice.href} key={notice.key}><span className={s.noteDate}>{notice.date ? shortDay(notice.date) : notice.status && status[notice.status]}</span><span>{noticeText(locale, notice)}</span></Link>) : <p className={s.empty}>{tx(locale, "No notices yet.", "아직 공지가 없어요.")}</p>}</div>
  </div></section>;
}

function About({ locale }: { locale: Locale }) {
  return <section className={s.abt}>
    <img className={s.abtImage} src={heroImage} alt="" loading="lazy" />
    <div className={`${s.in} ${s.pad}`}>
      <div className={s.txt}><h2>{tx(locale, "U.A.U is an artist crew run by UNFRAME gallery. Anyone can start a portfolio for free.", "U.A.U는 UNFRAME 갤러리가 운영하는 아티스트 크루예요. 포트폴리오는 누구나 무료로 시작할 수 있어요.")}</h2>
        <div className={s.acts2}><Link className={s.actLine} href="/about">{tx(locale, "About U.A.U", "U.A.U 소개 보기")}</Link><Link className={s.btn} href="/join#portfolio">{tx(locale, "Create a portfolio", "포트폴리오 만들기")}</Link></div></div>
      <LogoDraw again={tx(locale, "Draw again", "다시 그리기")} />
    </div>
  </section>;
}
