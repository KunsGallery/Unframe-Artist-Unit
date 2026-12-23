"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { db } from "../firebase-client";
import { useUserProfile } from "../profile";
import { maxPicks, seasonOpen, type Season, type SeasonEntry } from "./model";
import { seasonStore } from "./store";

type T = (ko: string, en: string) => string;
const when = (date: Date | null) => (date ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date) : "");

export function OpeningSeason() {
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const [season, setSeason] = useState<Season | null>();
  const [entries, setEntries] = useState<SeasonEntry[]>([]);
  const [picks, setPicks] = useState<string[]>([]), [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!db) { setSeason(null); return; }
    const store = seasonStore(db);
    const list = await store.published().catch(() => []);
    const current = list[0] || null;
    setSeason(current);
    if (!current) return;
    setEntries(await store.entries(current.id).catch(() => []));
    if (user) { const mine = await store.myBallot(current.id, user.uid).catch(() => []); setPicks(mine); setSaved(mine); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);

  const open = season ? seasonOpen(season) : false;
  const mySlug = profile?.publicSlug || "";
  const entered = Boolean(user && entries.some(entry => entry.uid === user.uid));
  const sorted = useMemo(() => [...entries].sort((a, b) => a.name.localeCompare(b.name, "ko")), [entries]);
  const nameOf = (slug: string) => entries.find(entry => entry.slug === slug)?.name || slug;

  if (season === undefined) return <main className="page-wrap season-page"><p>{t("불러오는 중…", "Loading…")}</p></main>;
  if (!season) return <main className="page-wrap season-page"><header className="season-head"><p>U.A.U OPENING SEASON</p><h1>{t("오프닝 시즌을 준비하고 있어요.", "The opening season is on its way.")}</h1><p>{t("기간이 정해지면 이 페이지에서 참가와 투표가 열려요.", "Entry and voting open here once the dates are set.")}</p></header></main>;

  async function enter() {
    if (!db || !user || !mySlug || busy) return;
    setBusy(true); setMessage("");
    try { await seasonStore(db).enter(season!.id, user.uid, mySlug, profile?.artistName || user.displayName || mySlug); await load(); setMessage(t("참가했어요. 이제 작가 페이지가 후보 목록에 보여요.", "You're in. Your page now shows in the list.")); }
    catch { setMessage(t("참가하지 못했어요. 시즌 기간에 가입한 작가 계정이고, 작가 페이지가 공개돼 있어야 해요.", "Couldn't enter. You need an artist account made during the season and a public page.")); }
    finally { setBusy(false); }
  }
  async function vote() {
    if (!db || !user || busy || picks.length === 0) return;
    setBusy(true); setMessage("");
    try { await seasonStore(db).vote(season!.id, user.uid, picks); setSaved(picks); setMessage(t("투표를 저장했어요. 기간 안에는 언제든 바꿀 수 있어요.", "Vote saved. You can change it until the season ends.")); }
    catch { setMessage(t("투표를 저장하지 못했어요. 시즌 기간인지 확인해 주세요.", "Couldn't save your vote. Check the season is open.")); }
    finally { setBusy(false); }
  }
  const toggle = (slug: string) => setPicks(current => current.includes(slug) ? current.filter(item => item !== slug) : current.length >= maxPicks ? current : [...current, slug]);

  return <main className="page-wrap season-page">
    <header className="season-head">
      <p>U.A.U OPENING SEASON</p>
      <h1>{season.title}</h1>
      {season.intro && <p>{season.intro}</p>}
      <div className="season-facts">
        <span>{t("기간", "Dates")} <b>{when(season.startsAt)} – {when(season.endsAt)}</b></span>
        <span>{t("점수", "Score")} <b>{t(`투표 ${season.weights.votes} · 팔로우 ${season.weights.follows} · 방문 ${season.weights.visits}`, `votes ${season.weights.votes} · follows ${season.weights.follows} · visits ${season.weights.visits}`)}</b></span>
        <span>{t("상", "Prize")} <b>{t("쿤스갤러리 5인 단체전 (1~3등 점수순, 특별상·우수상 심사)", "Kün's Gallery group show for 5 (top 3 by score, two juried awards)")}</b></span>
      </div>
    </header>

    {season.resultsPublished && <section className="season-block season-results">
      <h2>{t("결과", "Results")}</h2>
      <ol>{season.results.top.map(slug => <li key={slug}><Link className="text-link" href={`/artist/${slug}`}>{nameOf(slug)}</Link></li>)}</ol>
      {season.results.special.length > 0 && <p>{t("특별상", "Special award")}: {season.results.special.map(nameOf).join(", ")}</p>}
      {season.results.excellence.length > 0 && <p>{t("우수상", "Excellence award")}: {season.results.excellence.map(nameOf).join(", ")}</p>}
    </section>}

    {open && profile?.accountType === "artist" && !entered && <section className="season-block">
      <h2>{t("작가로 참가하기", "Enter as an artist")}</h2>
      <p className="season-note">{t("시즌 기간에 가입한 작가 계정만 참가할 수 있어요. 작가 페이지가 공개돼 있어야 후보로 보여요.", "Only artist accounts made during the season can enter, with a public page.")}</p>
      <div className="season-actions">{mySlug ? <button type="button" className="button button-blue" disabled={busy} onClick={() => void enter()}>{t("오프닝 시즌 참가", "Enter the season")}</button> : <Link className="button button-quiet" href="/dashboard/profile">{t("작가 페이지 먼저 만들기", "Make your page first")}</Link>}</div>
    </section>}

    <section className="season-block">
      <h2>{t(`참가 작가 ${entries.length}명`, `${entries.length} artists`)}</h2>
      {open && <p className="season-note">{user ? t(`마음에 드는 작가를 ${maxPicks}명까지 골라 투표해 주세요. 나 자신에게는 투표할 수 없어요.`, `Pick up to ${maxPicks} artists. You can't vote for yourself.`) : <><Link className="text-link" href="/login?mode=signup&intent=season">{t("가입하거나 로그인", "Sign up or sign in")}</Link>{t("하면 투표할 수 있어요.", " to vote.")}</>}</p>}
      {entries.length === 0 && <p className="season-note">{t("아직 참가한 작가가 없어요.", "No artists yet.")}</p>}
      <div className="season-grid">{sorted.map(entry => {
        const mine = entry.slug === mySlug;
        const chosen = picks.includes(entry.slug);
        return <div key={entry.uid} className="season-card" aria-pressed={chosen}>
          <strong>{entry.name}</strong>
          <Link className="text-link" href={`/artist/${entry.slug}`}>{t("작가 페이지", "Artist page")}</Link>
          {open && user && !mine && <button type="button" className={chosen ? "button button-blue" : "button button-quiet"} onClick={() => toggle(entry.slug)} disabled={!chosen && picks.length >= maxPicks}>{chosen ? t("고름", "Picked") : t("고르기", "Pick")}</button>}
          {mine && <small>{t("내 페이지", "Your page")}</small>}
        </div>;
      })}</div>
      {open && user && <div className="season-actions">
        <button type="button" className="button button-blue" disabled={busy || picks.length === 0 || picks.join() === saved.join()} onClick={() => void vote()}>{t(`투표 저장 (${picks.length}/${maxPicks})`, `Save vote (${picks.length}/${maxPicks})`)}</button>
        <span className="season-note">{t("한 계정에 한 번, 기간 안에는 바꿀 수 있어요. 팔로우와 방문은 로그인한 회원 한 명당 한 번씩 셉니다.", "One ballot per account, changeable until the end. Follows and visits count once per signed-in member.")}</span>
      </div>}
      {message && <p role="status">{message}</p>}
    </section>
  </main>;
}
