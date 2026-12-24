"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { ArrowLeft, Award, Dice5, Eye, EyeOff, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { kstMonth, kstWeek } from "../../community/activity-model";
import { drawId, monthLabel, previousMonth, previousWeek, programLimits, programReward, studioWinnersMax, weekLabel, type ProgramKind } from "../../programs/programs-model";
import { ProgramStamp, readChallenge, readDraw, str, type Challenge, type ChallengeEntry, type Draw, type StudioPost } from "../../programs/programs-client";
import { listImports, ImportError } from "../../join-import/client";
import { importOrbs } from "../../join-import/model";
import { OrbPayoutSwitch } from "./orb-payout-switch";
import { challengePool, confirmDraw, grantCredits, grantDrawCredits, grantImportOrbs, unpaidImports, postDrawNotice, restingFor, studioPool, unpaidWinners } from "../../programs/draw-actions";
import "../../dashboard/start/start-wizard.css";
import "../../artist-pages.css";
import "../../programs/programs.css";

const communityAdminRoles = ["super_admin", "editor", "curator", "moderator", "support"];

function nextMonth(month: string) {
  const [year, mon] = month.split("-").map(Number);
  return mon === 12 ? `${year + 1}-01` : `${year}-${String(mon + 1).padStart(2, "0")}`;
}

export function ProgramsAdmin() {
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const { user, loading } = useAuth();
  const [role, setRole] = useState("checking");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const canAct = communityAdminRoles.includes(role);

  useEffect(() => {
    if (!user || !db) { setRole(loading ? "checking" : "none"); return; }
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => setRole(snapshot.exists() && snapshot.data()?.active === true && communityAdminRoles.includes(String(snapshot.data()?.role)) ? String(snapshot.data()?.role) : "none"), () => setRole("none"));
  }, [user, loading]);

  const run = useCallback(async (label: string, work: () => Promise<string>) => {
    setBusy(label); setMessage("");
    try { setMessage(await work()); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(""); }
  }, []);

  if (role === "checking") return <main className="admin-page"><div className="auth-guard">{t("관리자 권한을 확인하고 있습니다…", "Checking administrator access…")}</div></main>;
  if (role === "none") return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{t("관리자 전용입니다.", "Admins only.")}</h1><Link className="button button-quiet" href="/admin">{t("관리자 홈으로", "Back to admin")}</Link></div></main>;

  const shared = { uid: user?.uid ?? "", busy, run, t };
  return <main className="admin-page"><div className="admin-wrap"><aside className="admin-nav"><span className="dash-label">{t("관리자 / UNFRAME", "Admin / UNFRAME")}</span><Link href="/admin"><ArrowLeft size={15} />{t("관리자 개요", "Admin overview")}</Link><a href="#theme">{t("이달의 테마", "Theme")}</a><a href="#challenge">{t("테마 챌린지 추첨", "Challenge draw")}</a><a href="#studio">{t("오픈 스튜디오 추첨", "Studio draw")}</a><a href="#join-import">{t("join 불러오기 선물", "Join import")}</a><a href="#credits">{t("크레딧 지급", "Credits")}</a></aside>
    <section className="admin-main start-wizard programs-admin">
      <h1>{t("테마 챌린지 · 오픈 스튜디오", "Theme challenge · Open studio")}</h1>
      <p className="start-note">{t(`추첨은 브라우저의 안전한 난수로 한 번만 해요. 다시 뽑기는 없어요. 확정하면 당첨자에게 ${programReward} 크레딧을 주고, 메인 표지에 걸고, 아틀리에 보드에 U.A.U 이름으로 결과 공지를 올려요. 지난번 당첨자는 한 번 쉬어요.`, `Each draw runs once with a secure random source; there is no redraw. Confirming pays ${programReward} credits, puts the picks on the cover and posts a U.A.U notice.`)}</p>
      {message && <p className="start-note" role="status">{message}</p>}
      {canAct && <>
        <ThemeEditor {...shared} />
        <DrawPanel {...shared} kind="challenge" />
        <DrawPanel {...shared} kind="studio" />
        <JoinImportOrbs {...shared} superAdmin={role === "super_admin"} />
        <CreditGrant {...shared} />
      </>}
    </section>
  </div></main>;
}

type Shared = { uid: string; busy: string; run: (label: string, work: () => Promise<string>) => Promise<void>; t: (ko: string, en: string) => string };

function ThemeEditor({ busy, run, t }: Shared) {
  const now = kstMonth(new Date());
  const [month, setMonth] = useState(now);
  const [theme, setTheme] = useState("");
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState("open");
  const [current, setCurrent] = useState<Challenge | null>(null);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "challenges", month), (snapshot) => {
      const value = snapshot.exists() ? readChallenge(snapshot.id, snapshot.data()) : null;
      setCurrent(value); setTheme(value?.theme ?? ""); setPrompt(value?.prompt ?? ""); setStatus(value?.status ?? "open");
    });
  }, [month]);
  const save = () => run("theme", async () => {
    if (!theme.trim()) throw new Error(t("테마 단어를 적어 주세요.", "Add a theme word."));
    await setDoc(doc(db!, "challenges", month), { month, theme: theme.trim().slice(0, programLimits.theme), prompt: prompt.trim().slice(0, programLimits.prompt), status, updatedAt: serverTimestamp() }, { merge: true });
    return t(`${monthLabel(month)} 테마를 저장했어요.`, "Theme saved.");
  });
  return <div id="theme" className="start-card">
    <div className="start-card-head"><span>THEME</span><h2>{t("이달의 테마", "Monthly theme")}</h2></div>
    <div className="artist-filter" role="group">{[now, nextMonth(now)].map((item) => <button key={item} type="button" className={month === item ? "is-active" : ""} aria-pressed={month === item} onClick={() => setMonth(item)}>{monthLabel(item)}</button>)}</div>
    <div className="programs-admin-form">
      <label>{t("테마 (한 단어)", "Theme word")}<input value={theme} maxLength={programLimits.theme} onChange={(event) => setTheme(event.target.value)} placeholder={t("예: 빛", "e.g. Light")} /></label>
      <label>{t("한두 문장 안내 (선택)", "Prompt (optional)")}<textarea rows={3} value={prompt} maxLength={programLimits.prompt} onChange={(event) => setPrompt(event.target.value)} /></label>
      <label>{t("상태", "Status")}<select value={status} onChange={(event) => setStatus(event.target.value)} disabled={current?.status === "drawn"}><option value="open">{t("참여 받는 중", "Open")}</option><option value="closed">{t("마감 (추첨 대기)", "Closed")}</option>{current?.status === "drawn" && <option value="drawn">{t("추첨 완료", "Drawn")}</option>}</select></label>
      <button type="button" className="button button-blue" disabled={Boolean(busy)} onClick={() => void save()}>{busy === "theme" ? t("저장 중…", "Saving…") : t("테마 저장", "Save theme")}</button>
    </div>
    <p className="start-note">{t("테마를 저장하고 '참여 받는 중'이면 /challenge 페이지에서 바로 참여를 받아요. 월말에 '마감'으로 바꾼 뒤 아래에서 추첨해 주세요.", "Open themes take entries on /challenge right away. Close at month end, then draw below.")}</p>
  </div>;
}

function DrawPanel({ uid, busy, run, t, kind }: Shared & { kind: ProgramKind }) {
  const now = new Date();
  const periods = kind === "challenge" ? [kstMonth(now), previousMonth(kstMonth(now))] : [previousWeek(kstWeek(now)), kstWeek(now)];
  const [period, setPeriod] = useState(periods[0]);
  const [count, setCount] = useState(studioWinnersMax);
  const [entries, setEntries] = useState<ChallengeEntry[]>([]);
  const [posts, setPosts] = useState<StudioPost[]>([]);
  const [resting, setResting] = useState<string[]>([]);
  const [draw, setDraw] = useState<Draw | null>(null);
  const [award, setAward] = useState<Challenge["editorAward"]>(null);
  const [unpaid, setUnpaid] = useState<string[]>([]);
  const [tick, setTick] = useState(0);
  const label = (value: string) => kind === "challenge" ? monthLabel(value) : weekLabel(value);

  useEffect(() => {
    if (!db) return;
    const firestore = db;
    let alive = true;
    void (async () => {
      const [rest, pool] = await Promise.all([restingFor(firestore, kind, period), kind === "challenge" ? challengePool(firestore, period) : studioPool(firestore, period)]);
      if (!alive) return;
      setResting(rest);
      if (kind === "challenge") setEntries(pool as ChallengeEntry[]); else setPosts(pool as StudioPost[]);
    })().catch(() => undefined);
    const stopDraw = onSnapshot(doc(firestore, "draws", drawId(kind, period)), async (snapshot) => {
      const value = snapshot.exists() ? readDraw(snapshot.id, snapshot.data()) : null;
      setDraw(value);
      setUnpaid(value ? await unpaidWinners(firestore, value).catch(() => []) : []);
    });
    const stopChallenge = kind === "challenge" ? onSnapshot(doc(firestore, "challenges", period), (snapshot) => setAward(snapshot.exists() ? readChallenge(snapshot.id, snapshot.data()).editorAward ?? null : null)) : () => undefined;
    return () => { alive = false; stopDraw(); stopChallenge(); };
  }, [kind, period, tick]);

  const items = kind === "challenge"
    ? entries.map((entry) => ({ id: entry.id, uid: entry.uid, name: entry.authorName, slug: entry.authorSlug, title: entry.title, image: entry.thumbnailImageUrl || entry.displayImageUrl || entry.imageUrl, hidden: entry.hidden, collection: "challenge_entries", entry }))
    : posts.map((post) => ({ id: post.id, uid: post.uid, name: post.authorName, slug: post.authorSlug, title: post.title, image: post.coverUrl, hidden: post.hidden, collection: "studio_posts", entry: null }));
  const artists = new Set(items.filter((item) => !item.hidden).map((item) => item.uid));
  const restingHere = Array.from(artists).filter((id) => resting.includes(id)).length;
  const winners = new Set((draw?.winners ?? []).map((winner) => winner.uid));
  const busyKey = `draw-${kind}`;

  const doDraw = () => run(busyKey, async () => {
    const seats = kind === "challenge" ? 3 : count;
    if (!window.confirm(t(`${label(period)} 추첨을 지금 확정할까요? 참여 작가 ${artists.size}명 가운데 ${seats}명을 뽑고, 다시 뽑을 수 없어요.`, `Confirm the draw for ${period}? It can't be redrawn.`))) return t("추첨을 하지 않았어요.", "Draw cancelled.");
    const saved = await confirmDraw(db!, uid, kind, period, count);
    const paid = await grantDrawCredits(db!, uid, saved);
    await postDrawNotice(db!, uid, saved);
    setTick((value) => value + 1);
    return t(`추첨을 확정했어요. ${saved.winners.map((winner) => winner.name).join(", ")} 작가에게 ${programReward} 크레딧씩 ${paid}건 지급하고 공지를 올렸어요.`, "Draw confirmed, credits paid and notice posted.");
  });
  const finish = () => run(busyKey, async () => {
    if (!draw) return "";
    const paid = await grantDrawCredits(db!, uid, draw);
    await postDrawNotice(db!, uid, draw);
    setTick((value) => value + 1);
    return t(`남은 크레딧 ${paid}건을 지급하고 공지를 확인했어요.`, `Paid ${paid} remaining prizes.`);
  });
  const toggleHidden = (item: typeof items[number]) => run(`hide-${item.id}`, async () => {
    await updateDoc(doc(db!, item.collection, item.id), { hidden: !item.hidden, updatedAt: serverTimestamp() });
    setTick((value) => value + 1);
    return item.hidden ? t(`'${item.title}'을 다시 보이게 했어요.`, "Shown again.") : t(`'${item.title}'을 가렸어요. 추첨에서도 빠져요.`, "Hidden; it's out of the draw.");
  });
  const pickAward = (item: typeof items[number]) => run(`award-${item.id}`, async () => {
    const same = award?.entryId === item.id;
    await setDoc(doc(db!, "challenges", period), { editorAward: same ? null : { entryId: item.id, uid: item.uid, name: item.name, slug: item.slug, title: item.title, imageUrl: item.entry?.displayImageUrl || item.entry?.imageUrl || item.image }, updatedAt: serverTimestamp() }, { merge: true });
    return same ? t("에디터 상을 취소했어요.", "Award removed.") : t(`'${item.title}'을 에디터 상으로 골랐어요. UNFRAME 벽 전시로 표시돼요.`, "Editor's award set.");
  });

  return <div id={kind} className="start-card">
    <div className="start-card-head"><span>{kind === "challenge" ? "THEME CHALLENGE" : "OPEN STUDIO"}</span><h2>{kind === "challenge" ? t("테마 챌린지 추첨", "Challenge draw") : t("오픈 스튜디오 추첨", "Open studio draw")}</h2></div>
    <div className="artist-filter" role="group">{periods.map((item) => <button key={item} type="button" className={period === item ? "is-active" : ""} aria-pressed={period === item} onClick={() => setPeriod(item)}>{label(item)}</button>)}<button type="button" onClick={() => setTick((value) => value + 1)} aria-label={t("새로고침", "Refresh")}><RefreshCw size={13} /></button></div>

    {draw ? <div className="programs-admin-result">
      <p className="start-note">{t(`${draw.confirmedAt ? draw.confirmedAt.toLocaleString("ko-KR") : ""}에 확정한 추첨이에요. 참여 ${draw.poolSize}명${draw.restedCount ? `, 쉰 작가 ${draw.restedCount}명` : ""}.`, `Confirmed. Pool ${draw.poolSize}.`)}</p>
      <ul className="start-list">{draw.winners.map((winner) => <li key={winner.uid}><ProgramStamp word="DRAWN" line="U.A.U" size={24} label="drawn" /><div><b>{winner.name}</b><small>{winner.title}{unpaid.includes(winner.uid) ? t(" · 크레딧 미지급", " · unpaid") : t(` · ${programReward} 크레딧 지급됨`, " · paid")}</small></div>{winner.slug && <Link className="text-link" href={`/artist/${winner.slug}`}>{t("페이지", "Page")}</Link>}</li>)}</ul>
      <div className="programs-actions">
        {draw.noticePostId ? <Link className="button button-quiet" href={`/community/${draw.noticePostId}`}>{t("올린 공지 보기", "View notice")}</Link> : null}
        {(unpaid.length > 0 || !draw.noticePostId) && <button type="button" className="button button-blue" disabled={Boolean(busy)} onClick={() => void finish()}>{t("남은 지급·공지 마저 하기", "Finish payouts and notice")}</button>}
      </div>
    </div> : <div className="programs-admin-result">
      <p className="start-note">{t(`참여 작가 ${artists.size}명 (가린 글 제외)${restingHere ? ` · 이 가운데 ${restingHere}명은 지난번 당첨이라 쉬어요` : ""}. ${kind === "challenge" ? "3명" : `${count}명`}을 뽑아요.`, `${artists.size} artists in the pool.`)}</p>
      <div className="programs-actions">
        {kind === "studio" && <div className="artist-filter" role="group" aria-label={t("뽑을 인원", "Seats")}>{[1, 2].map((value) => <button key={value} type="button" className={count === value ? "is-active" : ""} aria-pressed={count === value} onClick={() => setCount(value)}>{t(`${value}명`, `${value}`)}</button>)}</div>}
        <button type="button" className="button button-blue" disabled={Boolean(busy) || artists.size === 0} onClick={() => void doDraw()}><Dice5 size={15} /> {busy === busyKey ? t("추첨하는 중…", "Drawing…") : t("추첨하고 확정하기", "Draw and confirm")}</button>
      </div>
      {kind === "challenge" && <p className="start-note">{t("에디터 상은 추첨 전에 고르면 결과 공지에 함께 실려요. 크레딧은 없고 UNFRAME 벽 전시로 표시돼요.", "Pick the editor's award before the draw to include it in the notice.")}</p>}
    </div>}

    {items.length === 0 ? <p className="start-note">{t("아직 참여가 없어요.", "No entries yet.")}</p> : <ul className="programs-admin-pool">{items.map((item) => <li key={item.id} className={item.hidden ? "is-hidden" : ""}>
      <img src={item.image} alt="" loading="lazy" />
      <div><b>{item.title}</b><small>{item.name}{resting.includes(item.uid) ? t(" · 이번엔 쉬어요", " · resting") : ""}{winners.has(item.uid) ? t(" · 당첨", " · drawn") : ""}{award?.entryId === item.id ? t(" · 에디터 상", " · award") : ""}</small></div>
      {kind === "challenge" && !item.hidden && <button type="button" className={award?.entryId === item.id ? "button button-dark" : "button button-outline"} disabled={Boolean(busy)} onClick={() => void pickAward(item)}><Award size={13} /> {award?.entryId === item.id ? t("에디터 상", "Awarded") : t("에디터 상으로", "Award")}</button>}
      <button type="button" className="button button-quiet" disabled={Boolean(busy)} onClick={() => void toggleHidden(item)}>{item.hidden ? <><Eye size={13} /> {t("보이기", "Show")}</> : <><EyeOff size={13} /> {t("가리기", "Hide")}</>}</button>
    </li>)}</ul>}
  </div>;
}

function JoinImportOrbs({ uid, busy, run, t, superAdmin }: Shared & { superAdmin: boolean }) {
  const { user } = useAuth();
  const [waiting, setWaiting] = useState<Array<{ uid: string; name: string }> | null>(null);
  const [problem, setProblem] = useState("");
  const load = useCallback(async () => {
    if (!db || !user) return;
    setProblem("");
    try { setWaiting(await unpaidImports(db, (await listImports(user)).map((item) => item.uauUid))); }
    catch (error) { setProblem(error instanceof ImportError && error.message === "admin" ? "admin" : "failed"); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  const payAll = () => run("join-import", async () => {
    let paid = 0, missed = 0;
    for (const artist of waiting || []) {
      // One refusal, for example someone just paid automatically, must not stop the others.
      try { await grantImportOrbs(db!, uid, artist.uid); paid += 1; } catch { missed += 1; }
    }
    await load();
    return t(`${paid}명에게 오브 ${importOrbs}개씩 지급했어요.${missed ? ` ${missed}명은 건너뛰었어요. 아직 명단에 있으면 다시 눌러 주세요.` : ""}`, `Gave ${importOrbs} Orbs to ${paid} artists.${missed ? ` ${missed} skipped; press again if they are still listed.` : ""}`);
  });
  return <div id="join-import" className="start-card">
    <div className="start-card-head"><span>JOIN</span><h2>{t("join 정보 불러오기 선물", "Thank-you for the join import")}</h2></div>
    <p className="start-note">{t(`같은 구글 계정으로 join 정보를 불러온 작가에게 오브 ${importOrbs}개를 한 번만 드려요. 자동 지급이 켜져 있으면 바로 들어가고, 아래 명단에는 아직 못 받은 작가만 보여요.`, `Artists who brought in their join details get ${importOrbs} Orbs once. With automatic payment on they arrive right away; only artists still waiting are listed.`)}</p>
    {superAdmin && user && <OrbPayoutSwitch user={user} t={t} />}
    {problem ? <p className="start-note" role="alert">{problem === "admin" ? t("join 관리자 구글 계정으로 로그인하면 명단이 보여요.", "Sign in with a join admin's Google account to see the list.") : t("명단을 불러오지 못했어요.", "The list could not be loaded.")} <button type="button" className="text-button" onClick={() => void load()}>{t("다시 불러오기", "Try again")}</button></p>
      : waiting === null ? <p className="start-note">{t("명단을 확인하는 중…", "Checking…")}</p>
        : waiting.length === 0 ? <p className="start-note">{t("지금 기다리는 작가가 없어요.", "Nobody is waiting.")}</p>
          : <><ul className="programs-admin-pool">{waiting.map((artist) => <li key={artist.uid}><div><b>{artist.name}</b></div></li>)}</ul>
            <button type="button" className="button button-blue" disabled={Boolean(busy)} onClick={() => void payAll()}>{busy === "join-import" ? t("지급 중…", "Granting…") : t(`${waiting.length}명에게 오브 ${importOrbs}개씩 지급하기`, `Give ${importOrbs} Orbs to ${waiting.length}`)}</button></>}
  </div>;
}

function CreditGrant({ uid, busy, run, t }: Shared) {
  const [artists, setArtists] = useState<Array<{ uid: string; name: string }>>([]);
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState(3);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!db) return;
    void getDocs(query(collection(db, "users"), where("accountType", "==", "artist"))).then((snapshot) => setArtists(snapshot.docs.map((item) => ({ uid: item.id, name: str(item.data().artistName) || str(item.data().displayName) || str(item.data().publicSlug) || item.id })).sort((a, b) => a.name.localeCompare(b.name, "ko"))));
  }, []);
  const chosen = useMemo(() => artists.find((artist) => artist.uid === target), [artists, target]);
  const grant = () => run("grant", async () => {
    if (!chosen) throw new Error(t("작가를 골라 주세요.", "Choose an artist."));
    if (!note.trim()) throw new Error(t("지급 이유를 적어 주세요. 작가의 내역에 보여요.", "Add a note; the artist sees it."));
    await grantCredits(db!, uid, chosen.uid, amount, note);
    setNote("");
    return t(`${chosen.name} 작가에게 ${amount} 크레딧을 지급했어요.`, `Granted ${amount} credits to ${chosen.name}.`);
  });
  return <div id="credits" className="start-card">
    <div className="start-card-head"><span>CREDITS</span><h2>{t("크레딧 직접 지급", "Grant credits")}</h2></div>
    <p className="start-note">{t("행사 참여, 오류 보상처럼 따로 드릴 때만 써요. 한 번에 1~100, 이유는 작가의 크레딧 내역에 그대로 보여요. 크레딧은 순위나 추첨 확률에 쓰이지 않아요.", "For one-off grants. 1 to 100 at a time; the artist sees the note.")}</p>
    <div className="programs-admin-form">
      <label>{t("작가", "Artist")}<select value={target} onChange={(event) => setTarget(event.target.value)}><option value="">{t("작가 고르기", "Choose")}</option>{artists.map((artist) => <option key={artist.uid} value={artist.uid}>{artist.name}</option>)}</select></label>
      <label>{t("크레딧", "Credits")}<input type="number" min={1} max={100} value={amount} onChange={(event) => setAmount(Math.round(Number(event.target.value)))} /></label>
      <label>{t("이유", "Note")}<input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} placeholder={t("예: 12월 아티스트 토크 참여", "e.g. December artist talk")} /></label>
      <button type="button" className="button button-blue" disabled={Boolean(busy)} onClick={() => void grant()}>{busy === "grant" ? t("지급 중…", "Granting…") : t("지급하기", "Grant")}</button>
    </div>
  </div>;
}
