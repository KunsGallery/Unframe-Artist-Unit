"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrayRemove, arrayUnion, collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch, type Firestore } from "firebase/firestore";
import { ArrowLeft, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { activeSealTier } from "../../membership-seal";
import { ActivityLine, EditorPickStamp } from "../../components/activity-marks";
import { activityParts, activityScore, communityParts, kstDay, kstMonth, markCount, scoreMax, type ActivityLedger, type ActivityMarks, type ActivityResult, type ScoreComment, type ScoreEngagement, type ScorePost, type ScoreVote } from "../../community/activity-model";
import "../../dashboard/start/start-wizard.css";
import "../../artist-pages.css";

const communityAdminRoles = ["super_admin", "editor", "curator", "moderator", "support"];
const autoRunAfterHours = 20;

type Row = {
  uid: string;
  slug: string;
  name: string;
  reviewed: boolean;
  tier: "founding" | "member" | null;
  hasPublic: boolean;
  editorPicks: string[];
  offlineDates: string[];
  result: ActivityResult;
};

type Loose = Record<string, unknown>;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value && "toDate" in value && typeof (value as { toDate: unknown }).toDate === "function") return (value as { toDate: () => Date }).toDate();
  if (typeof value === "string" || typeof value === "number") { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }
  return null;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");
const list = <T,>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);

/** Reads everything the score needs, scores every artist account and saves the results. */
async function calculateAll(firestore: Firestore, by: string) {
  const now = new Date();
  const [users, profiles, engagements, posts, comments, votes, scores, inputs, entries, studio] = await Promise.all([
    getDocs(query(collection(firestore, "users"), where("accountType", "==", "artist"))),
    getDocs(collection(firestore, "public_profiles")),
    getDocs(collection(firestore, "engagement_events")),
    getDocs(collection(firestore, "community_posts")),
    getDocs(collection(firestore, "community_comments")),
    getDocs(collection(firestore, "community_votes")),
    getDocs(collection(firestore, "activity_scores")),
    getDocs(collection(firestore, "activity_inputs")),
    getDocs(collection(firestore, "challenge_entries")),
    getDocs(collection(firestore, "studio_posts")),
  ]);
  // Theme challenge entries and open studio posts count as active weeks.
  const programDatesByUid = new Map<string, Date[]>();
  for (const item of [...entries.docs, ...studio.docs]) {
    const data = item.data() as Loose;
    const at = toDate(data.createdAt);
    if (data.hidden === true || !at || !str(data.uid)) continue;
    programDatesByUid.set(str(data.uid), [...(programDatesByUid.get(str(data.uid)) ?? []), at]);
  }
  const profileBySlug = new Map(profiles.docs.map((item) => [item.id, item.data() as Loose]));
  const ledgerByUid = new Map(scores.docs.map((item) => [item.id, (item.data() as Loose).ledger as ActivityLedger | undefined]));
  const offlineByUid = new Map(inputs.docs.map((item) => [item.id, list<string>((item.data() as Loose).offlineDates)]));
  const events = engagements.docs.map((item) => { const data = item.data() as Loose; return { actorUid: str(data.actorUid), action: str(data.action), targetType: str(data.targetType), targetId: str(data.targetId), at: toDate(data.updatedAt) ?? toDate(data.createdAt), active: data.active === false ? false : undefined } satisfies ScoreEngagement; });
  const community = {
    posts: posts.docs.map((item) => { const data = item.data() as Loose; return { id: item.id, authorUid: str(data.authorUid), authorName: str(data.authorName), authorSlug: str(data.authorSlug), board: str(data.board), hidden: data.hidden === true, createdAt: toDate(data.createdAt) } satisfies ScorePost; }),
    comments: comments.docs.map((item) => { const data = item.data() as Loose; return { id: item.id, postId: str(data.postId), authorUid: str(data.authorUid), authorName: str(data.authorName), authorSlug: str(data.authorSlug), body: str(data.body), hidden: data.hidden === true, createdAt: toDate(data.createdAt) } satisfies ScoreComment; }),
    votes: votes.docs.map((item) => { const data = item.data() as Loose; return { postId: str(data.postId), uid: str(data.uid), createdAt: toDate(data.createdAt) } satisfies ScoreVote; }),
    accountCreated: Object.fromEntries(users.docs.map((item) => [item.id, toDate((item.data() as Loose).createdAt)])),
  };

  const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const userDoc of users.docs) {
    const user = userDoc.data() as Loose;
    const slug = str(user.publicSlug);
    const profile = slug ? profileBySlug.get(slug) : undefined;
    const works = list<Loose>(user.siteWorks ?? profile?.siteWorks).map((work) => ({ id: str(work.id), title: str(work.title), year: str(work.year) })).filter((work) => work.id);
    const workIds = new Set(works.map((work) => work.id));
    const result = activityScore({
      now,
      uid: userDoc.id,
      slug,
      works,
      exhibitions: list<Loose>(user.siteExhibitions ?? profile?.siteExhibitions).map((entry) => ({ id: str(entry.id), year: str(entry.year), month: str(entry.month), day: str(entry.day), eventDate: str(entry.eventDate), category: str(entry.category) || undefined })),
      statement: str(user.artistStatement) || str(profile?.artistStatement),
      profileUpdatedAt: toDate(user.updatedAt),
      engagements: events.filter((event) => (event.targetType === "artist" && slug && event.targetId === slug) || (event.targetType === "work" && workIds.has(event.targetId))),
      offlineDates: offlineByUid.get(userDoc.id) ?? [],
      programDates: programDatesByUid.get(userDoc.id) ?? [],
      ledger: ledgerByUid.get(userDoc.id) ?? null,
      community,
    });
    const name = str(user.artistName) || str(user.displayName) || str(profile?.artistName) || slug || userDoc.id;
    writes.push((batch) => batch.set(doc(firestore, "activity_scores", userDoc.id), {
      uid: userDoc.id, slug, name,
      total: result.total, activity: result.activity, parts: result.parts, community: result.community,
      marks: result.marks, counts: result.counts, ledger: result.ledger,
      computedAt: serverTimestamp(),
    }));
    if (profile) {
      const before = (profile.activityMarks ?? {}) as Partial<ActivityMarks>;
      const changed = (Object.keys(result.marks) as Array<keyof ActivityMarks>).some((key) => Boolean(before[key]) !== result.marks[key]);
      if (changed) writes.push((batch) => batch.set(doc(firestore, "public_profiles", slug), { activityMarks: { ...result.marks, updatedAt: now.toISOString() } }, { merge: true }));
    }
  }
  for (let start = 0; start < writes.length; start += 400) {
    const batch = writeBatch(firestore);
    writes.slice(start, start + 400).forEach((write) => write(batch));
    await batch.commit();
  }
  await setDoc(doc(firestore, "activity_runs", "latest"), { at: serverTimestamp(), artists: users.size, by });
}

export function ActivityAdmin() {
  const { locale } = useLanguage();
  const t = (ko: string, en: string) => tx(locale, en, ko);
  const { user, loading } = useAuth();
  const [role, setRole] = useState("checking");
  const [rows, setRows] = useState<Row[]>([]);
  const [lastRun, setLastRun] = useState<Date | null | undefined>(undefined);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [month, setMonth] = useState(() => kstMonth(new Date()));
  const [filter, setFilter] = useState<"crew" | "free" | "full" | "all">("crew");
  const [open, setOpen] = useState("");
  const [offlineDate, setOfflineDate] = useState(() => kstDay(new Date()));
  const autoRan = useRef(false);
  const canAct = communityAdminRoles.includes(role);

  useEffect(() => {
    if (!user || !db) { setRole(loading ? "checking" : "none"); return; }
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => setRole(snapshot.exists() && snapshot.data()?.active === true && communityAdminRoles.includes(String(snapshot.data()?.role)) ? String(snapshot.data()?.role) : "none"), () => setRole("none"));
  }, [user, loading]);

  const load = useCallback(async () => {
    if (!db) return;
    const [users, profiles, scores, inputs, runs] = await Promise.all([
      getDocs(query(collection(db, "users"), where("accountType", "==", "artist"))),
      getDocs(collection(db, "public_profiles")),
      getDocs(collection(db, "activity_scores")),
      getDocs(collection(db, "activity_inputs")),
      getDocs(collection(db, "activity_runs")),
    ]);
    const profileBySlug = new Map(profiles.docs.map((item) => [item.id, item.data() as Loose]));
    const scoreByUid = new Map(scores.docs.map((item) => [item.id, item.data() as Loose]));
    const offlineByUid = new Map(inputs.docs.map((item) => [item.id, list<string>((item.data() as Loose).offlineDates)]));
    const latest = runs.docs.find((item) => item.id === "latest");
    setLastRun(latest ? toDate((latest.data() as Loose).at) : null);
    setRows(users.docs.flatMap((item) => {
      const data = item.data() as Loose;
      const score = scoreByUid.get(item.id);
      if (!score) return [];
      const slug = str(data.publicSlug);
      const profile = slug ? profileBySlug.get(slug) : undefined;
      return [{
        uid: item.id, slug,
        name: str(data.artistName) || str(data.displayName) || slug || item.id,
        reviewed: data.verificationStatus === "approved" || profile?.verificationStatus === "approved",
        tier: activeSealTier(profile?.membership),
        hasPublic: Boolean(profile),
        editorPicks: list<string>(profile?.editorPicks),
        offlineDates: offlineByUid.get(item.id) ?? [],
        result: { parts: score.parts, activity: score.activity, community: score.community, total: score.total, marks: score.marks, counts: score.counts, ledger: score.ledger } as ActivityResult,
      }];
    }));
  }, []);

  const run = useCallback(async (label: string, work: () => Promise<void>, done: string) => {
    setBusy(label); setMessage("");
    try { await work(); await load(); setMessage(done); }
    catch (error) { setMessage(error instanceof Error ? error.message : t("반영하지 못했어요.", "Could not apply.")); }
    finally { setBusy(""); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, locale]);

  const recalculate = useCallback(() => run("calc", () => calculateAll(db!, user?.uid ?? ""), t("점수와 활동 칸을 다시 셌어요.", "Scores and marks recalculated.")), [run, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (canAct) void load().catch((error) => setMessage(error instanceof Error ? error.message : String(error))); }, [canAct, load]);

  // Scores are recounted once a day: the first admin to open this page after 20 hours starts it.
  useEffect(() => {
    if (!canAct || lastRun === undefined || autoRan.current || busy) return;
    if (lastRun && Date.now() - lastRun.getTime() < autoRunAfterHours * 60 * 60 * 1000) return;
    autoRan.current = true;
    void recalculate();
  }, [busy, canAct, lastRun, recalculate]);

  const shown = useMemo(() => rows
    .filter((row) => filter === "all" || (filter === "full" ? row.reviewed && markCount(row.result.marks) === 4 : row.reviewed && (filter === "crew" || !row.tier)))
    .sort((a, b) => b.result.total - a.result.total || a.name.localeCompare(b.name)), [filter, rows]);
  const picked = rows.filter((row) => row.editorPicks.includes(month));

  async function togglePick(row: Row) {
    if (!db || !row.slug || !row.hasPublic) return;
    const firestore = db;
    const on = !row.editorPicks.includes(month);
    await run(`pick-${row.uid}`, async () => {
      const batch = writeBatch(firestore);
      batch.set(doc(firestore, "public_profiles", row.slug), { editorPicks: on ? arrayUnion(month) : arrayRemove(month) }, { merge: true });
      batch.set(doc(firestore, "editor_picks", month), { month, slugs: on ? arrayUnion(row.slug) : arrayRemove(row.slug), updatedAt: serverTimestamp() }, { merge: true });
      await batch.commit();
    }, on ? t(`${row.name} 작가를 ${month} 에디터 픽으로 골랐어요.`, `${row.name} is an editor pick for ${month}.`) : t(`${row.name} 작가를 ${month} 에디터 픽에서 뺐어요.`, `${row.name} removed from ${month} picks.`));
  }

  async function addOffline(row: Row) {
    if (!db || !/^\d{4}-\d{2}-\d{2}$/.test(offlineDate)) return;
    const firestore = db;
    await run(`off-${row.uid}`, async () => {
      await setDoc(doc(firestore, "activity_inputs", row.uid), { offlineDates: arrayUnion(offlineDate), updatedAt: serverTimestamp() }, { merge: true });
      await calculateAll(firestore, user?.uid ?? "");
    }, t(`${row.name} 작가의 ${offlineDate} 오프라인 참여를 적고 다시 셌어요.`, `Recorded ${offlineDate} for ${row.name} and recalculated.`));
  }

  async function removeOffline(row: Row, date: string) {
    if (!db) return;
    const firestore = db;
    await run(`off-${row.uid}`, async () => {
      await setDoc(doc(firestore, "activity_inputs", row.uid), { offlineDates: arrayRemove(date), updatedAt: serverTimestamp() }, { merge: true });
      await calculateAll(firestore, user?.uid ?? "");
    }, t(`${date} 기록을 지우고 다시 셌어요.`, `Removed ${date} and recalculated.`));
  }

  if (role === "checking") return <main className="admin-page"><div className="auth-guard">{t("관리자 권한을 확인하고 있습니다…", "Checking administrator access…")}</div></main>;
  if (role === "none") return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{t("관리자 전용입니다.", "Admins only.")}</h1><Link className="button button-quiet" href="/admin">{t("관리자 홈으로", "Back to admin")}</Link></div></main>;

  const tierLabel = (row: Row) => row.tier === "founding" ? t("창립 멤버", "Founding") : row.tier === "member" ? t("멤버", "Member") : row.reviewed ? t("크루(무료)", "Crew (free)") : t("심사 전", "Not reviewed");

  return <main className="admin-page"><div className="admin-wrap"><aside className="admin-nav"><span className="dash-label">{t("관리자 / UNFRAME", "Admin / UNFRAME")}</span><Link href="/admin"><ArrowLeft size={15} />{t("관리자 개요", "Admin overview")}</Link><a href="#picks">{t("에디터 픽", "Editor picks")} <b>{picked.length}</b></a><a href="#scores">{t("활동 점수", "Activity scores")}</a></aside>
    <section className="admin-main start-wizard activity-admin">
      <h1>{t("활동 점수와 에디터 픽", "Activity and editor picks")}</h1>
      <p className="start-note">{t(`활동 점수 100점(최근 90일) + 커뮤니티 20점(최근 30일) = ${scoreMax}점. 작가에게 순위는 보여 주지 않고, 각자 자기 점수만 커뮤니티 탭에서 봐요. 이 페이지를 연 관리자가 있으면 ${autoRunAfterHours}시간마다 한 번 자동으로 다시 셉니다.`, `Activity 100 (90 days) + community 20 (30 days) = ${scoreMax}. Artists see only their own score. Opening this page recounts once every ${autoRunAfterHours} hours.`)}</p>
      <div className="activity-admin-bar">
        <span>{lastRun ? t(`마지막 계산 ${lastRun.toLocaleString("ko-KR")}`, `Last run ${lastRun.toLocaleString("en-US")}`) : t("아직 계산 전이에요.", "Not calculated yet.")}</span>
        <button type="button" className="button button-blue" disabled={!canAct || Boolean(busy)} onClick={() => void recalculate()}><RefreshCw size={14} /> {busy === "calc" ? t("세는 중…", "Counting…") : t("지금 다시 세기", "Recount now")}</button>
      </div>
      {message && <p className="start-note" role="status">{message}</p>}

      <div id="picks" className="start-card">
        <div className="start-card-head"><span>EDITOR PICK</span><h2>{t("에디터 픽", "Editor picks")}</h2></div>
        <label className="activity-admin-month">{t("달", "Month")} <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
        {picked.length === 0 ? <p className="start-note">{t("이 달에 고른 작가가 아직 없어요. 아래 표에서 '픽으로 고르기'를 누르면 작가 페이지 맨 위에 주홍 도장이 찍혀요.", "No picks for this month yet. Use 'Pick' in the table below.")}</p>
          : <ul className="start-list">{picked.map((row) => <li key={row.uid}><EditorPickStamp size={22} locale={locale} /><div><b>{row.name}</b><small>{tierLabel(row)} · {row.result.total}/{scoreMax}</small></div>{row.slug && <Link className="text-link" href={`/artist/${row.slug}`}>{t("페이지", "Page")}</Link>}<button type="button" className="button button-quiet" disabled={Boolean(busy)} onClick={() => void togglePick(row)}>{t("빼기", "Remove")}</button></li>)}</ul>}
      </div>

      <div id="scores" className="start-card">
        <div className="start-card-head"><span>ACTIVITY</span><h2>{t("활동 점수", "Activity scores")}</h2></div>
        <div className="artist-filter" role="group" aria-label={t("작가 거르기", "Filter artists")}>
          {([["crew", t("심사 통과 작가", "Reviewed")], ["free", t("무료 크루만", "Free crew")], ["full", t("네 칸 다 찬 작가", "All four marks")], ["all", t("모든 작가 계정", "All artist accounts")]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} className={filter === id ? "is-active" : ""} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
        <label className="activity-admin-month">{t("오프라인 참여 날짜", "Offline date")} <input type="date" value={offlineDate} onChange={(event) => setOfflineDate(event.target.value)} /></label>
        {shown.length === 0 ? <p className="start-note">{rows.length === 0 ? t("아직 계산된 작가가 없어요. '지금 다시 세기'를 눌러 주세요.", "No scores yet. Press Recount now.") : t("이 조건에 맞는 작가가 없어요.", "No artists match.")}</p> : <table className="activity-admin-table">
          <thead><tr><th scope="col">{t("작가", "Artist")}</th><th scope="col">{t("활동", "Marks")}</th><th scope="col">{t("합계", "Total")}</th><th scope="col">{t("활동 100", "Activity")}</th><th scope="col">{t("커뮤니티 20", "Community")}</th><th scope="col"><span className="sr-only">{t("작업", "Actions")}</span></th></tr></thead>
          <tbody>{shown.map((row) => <Fragment key={row.uid}>
            <tr>
              <th scope="row"><button type="button" className="text-link" aria-expanded={open === row.uid} onClick={() => setOpen(open === row.uid ? "" : row.uid)}>{row.name}</button><small>{tierLabel(row)}</small></th>
              <td><ActivityLine marks={row.result.marks} locale={locale} size={11} /></td>
              <td><b>{row.result.total}</b></td>
              <td>{row.result.activity}</td>
              <td>{row.result.community?.total ?? 0}</td>
              <td className="activity-admin-actions">
                <button type="button" className="button button-quiet" disabled={!canAct || Boolean(busy)} onClick={() => void addOffline(row)}><Plus size={13} /> {t("오프라인", "Offline")}</button>
                {row.reviewed && row.hasPublic && <button type="button" className={row.editorPicks.includes(month) ? "button button-dark" : "button button-outline"} disabled={!canAct || Boolean(busy)} aria-pressed={row.editorPicks.includes(month)} onClick={() => void togglePick(row)}>{row.editorPicks.includes(month) ? t("픽 됨", "Picked") : t("픽으로 고르기", "Pick")}</button>}
              </td>
            </tr>
            {open === row.uid && <tr className="activity-admin-detail"><td colSpan={6}>
              <ul>{activityParts.map((part) => <li key={part.id}><span>{t(part.ko, part.en)}</span><b>{row.result.parts?.[part.id] ?? 0}/{part.max}</b></li>)}{communityParts.map((part) => <li key={part.id}><span>{t(`커뮤니티 ${part.ko}`, `Community ${part.en.toLowerCase()}`)}</span><b>{row.result.community?.[part.id] ?? 0}/{part.max}</b></li>)}</ul>
              <p>{t(`새 작품 ${row.result.counts?.newWorks ?? 0}점 · 새 전시 ${row.result.counts?.newExhibitions ?? 0}건 · 활동한 주 ${row.result.counts?.activeWeeks ?? 0}/13 · 응원한 사람 ${row.result.counts?.cheers ?? 0}명 · 방문한 사람 ${row.result.counts?.visitors ?? 0}명`, `New works ${row.result.counts?.newWorks ?? 0} · shows ${row.result.counts?.newExhibitions ?? 0} · active weeks ${row.result.counts?.activeWeeks ?? 0}/13 · cheers ${row.result.counts?.cheers ?? 0} · visitors ${row.result.counts?.visitors ?? 0}`)}</p>
              {row.offlineDates.length > 0 && <p>{t("오프라인 참여", "Offline")}: {row.offlineDates.slice().sort().reverse().map((date) => <button key={date} type="button" className="activity-admin-chip" disabled={!canAct || Boolean(busy)} onClick={() => void removeOffline(row, date)} title={t("누르면 지워요", "Click to remove")}>{date} ×</button>)}</p>}
            </td></tr>}
          </Fragment>)}</tbody>
        </table>}
      </div>
    </section></div></main>;
}
