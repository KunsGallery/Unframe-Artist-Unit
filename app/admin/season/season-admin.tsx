"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { ArrowLeft, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { computeScores, emptySeason, fromKstInput, seasonProblems, toKstInput, type Season, type ScoreRow } from "../../opening-season/model";
import { seasonStore } from "../../opening-season/store";
import { inviteRules, normalizeCode, validCode, type InviteCode } from "../../invites/model";
import { inviteStore } from "../../invites/store";

const editorRoles = ["super_admin", "editor", "curator"];
type T = (ko: string, en: string) => string;

export function SeasonAdmin() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const [role, setRole] = useState("checking");
  useEffect(() => {
    if (!db || !user) { setRole(loading ? "checking" : "none"); return; }
    return onSnapshot(doc(db, "admins", user.uid), s => setRole(s.exists() && s.data()?.active === true && editorRoles.includes(String(s.data()?.role)) ? String(s.data()?.role) : "none"), () => setRole("none"));
  }, [user, loading]);

  if (role === "checking") return <main className="admin-page"><div className="auth-guard">{t("관리자 권한을 확인하고 있습니다…", "Checking administrator access…")}</div></main>;
  if (role === "none") return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{t("편집 권한이 있는 관리자 전용입니다.", "Editors only.")}</h1><Link className="button button-quiet" href="/admin">{t("관리자 홈으로", "Back to admin")}</Link></div></main>;
  return <main className="admin-page page-wrap season-page">
    <Link className="text-link" href="/admin"><ArrowLeft size={14} /> {t("관리자 홈", "Admin home")}</Link>
    <header className="season-head"><h1>{t("오프닝 시즌 · 초대코드", "Opening season · invite codes")}</h1>
      <p>{t("시즌 기간과 배점을 정하고, 점수를 보며 수상자를 고른 뒤 결과를 공개해요. 점수는 이 화면에서만 보이고, 결과는 공개 버튼을 눌러야 사이트에 나가요.", "Set the dates and weights, watch the ranking, pick winners and publish. Scores show only here; results go live only when you publish.")}</p></header>
    <SeasonEditor t={t} />
    <CodeManager t={t} />
  </main>;
}

function SeasonEditor({ t }: { t: T }) {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [draft, setDraft] = useState<Season>(() => emptySeason("opening-2027"));
  const [isNew, setIsNew] = useState(true);
  const [rows, setRows] = useState<ScoreRow[]>();
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!db) return;
    const list = await seasonStore(db).all().catch(() => []);
    setSeasons(list);
    if (list[0]) { setDraft(list[0]); setIsNew(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const score = useCallback(async (season: Season) => {
    if (!db || isNew) return;
    const store = seasonStore(db);
    const [entries, ballots, engagements] = await Promise.all([store.entries(season.id), store.ballots(season.id), store.engagements()]);
    setRows(computeScores(season, entries, ballots, engagements));
  }, [isNew]);
  useEffect(() => { if (!isNew) void score(draft).catch(() => setRows([])); }, [draft.id, isNew]); // eslint-disable-line react-hooks/exhaustive-deps

  const problems = seasonProblems(draft);
  const patch = (values: Partial<Season>) => setDraft(current => ({ ...current, ...values }));
  const setAward = (slug: string, kind: "special" | "excellence" | "") => setDraft(current => {
    const results = { ...current.results, special: current.results.special.filter(s => s !== slug), excellence: current.results.excellence.filter(s => s !== slug) };
    if (kind) results[kind] = [...results[kind], slug];
    return { ...current, results };
  });
  const awardOf = (slug: string) => draft.results.special.includes(slug) ? "special" : draft.results.excellence.includes(slug) ? "excellence" : "";
  const topThree = useMemo(() => (rows || []).filter(row => !awardOf(row.slug)).slice(0, 3).map(row => row.slug), [rows, draft.results]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(values: Partial<Season> = {}) {
    if (!db || busy) return;
    const next = { ...draft, ...values };
    if (seasonProblems(next).length) { setMessage(t("시즌 주소, 제목, 시작·끝 시각을 확인해 주세요.", "Check the id, title and dates.")); return; }
    setBusy(true); setMessage("");
    try { await seasonStore(db).save(next); setDraft(next); setIsNew(false); setMessage(t("저장했어요.", "Saved.")); setSeasons(await seasonStore(db).all()); }
    catch { setMessage(t("저장하지 못했어요. 편집 권한을 확인해 주세요.", "Couldn't save. Check your editor access.")); }
    finally { setBusy(false); }
  }

  return <section className="admin-tool season-block">
    <h2>{t("시즌", "Season")}</h2>
    {seasons.length > 1 && <label>{t("다른 시즌", "Other seasons")}<select value={draft.id} onChange={e => { const found = seasons.find(s => s.id === e.target.value); if (found) { setDraft(found); setIsNew(false); setRows(undefined); } }}>{seasons.map(s => <option key={s.id} value={s.id}>{s.title || s.id}</option>)}</select></label>}
    <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <label>{t("시즌 주소 (영문 소문자·숫자·하이픈, 처음 저장 뒤엔 못 바꿔요)", "Season id (lowercase, set once)")}<input value={draft.id} disabled={!isNew} onChange={e => patch({ id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) })} /></label>
      <label>{t("제목", "Title")}<input value={draft.title} maxLength={80} onChange={e => patch({ title: e.target.value })} placeholder={t("U.A.U 오프닝 시즌", "U.A.U Opening Season")} /></label>
      <label>{t("소개", "Intro")}<textarea rows={4} value={draft.intro} maxLength={2000} onChange={e => patch({ intro: e.target.value })} /></label>
      <label>{t("시작 (한국 시간)", "Starts (KST)")}<input type="datetime-local" value={toKstInput(draft.startsAt)} onChange={e => patch({ startsAt: fromKstInput(e.target.value) })} /></label>
      <label>{t("끝 (한국 시간)", "Ends (KST)")}<input type="datetime-local" value={toKstInput(draft.endsAt)} onChange={e => patch({ endsAt: fromKstInput(e.target.value) })} /></label>
      <div className="season-weights">{(["votes", "follows", "visits"] as const).map(key => <label key={key}>{{ votes: t("투표", "Votes"), follows: t("팔로우", "Follows"), visits: t("방문", "Visits") }[key]}<input type="number" min={0} max={100} value={draft.weights[key]} onChange={e => patch({ weights: { ...draft.weights, [key]: Number(e.target.value) } })} /></label>)}</div>
      <label className="cv-check"><input type="checkbox" checked={draft.published} onChange={e => patch({ published: e.target.checked })} /> {t("시즌 페이지 공개 (기간 안이면 참가·투표가 열려요)", "Show the season page (entry and voting open during the dates)")}</label>
      <p className="season-note">{t("참가 자격: 시작부터 끝 사이에 가입한 작가 계정. 오픈 뒤 2주라면 시작을 오픈 시각, 끝을 14일 뒤로 넣어 주세요.", "Eligible: artist accounts created between start and end. For two weeks after launch, set start to launch and end 14 days later.")}</p>
      <button type="submit" className="button button-blue" disabled={busy || problems.length > 0}>{t("시즌 저장", "Save season")}</button>
    </form>

    {!isNew && <>
      <div className="season-actions"><h2 style={{ margin: 0 }}>{t("실시간 순위", "Live ranking")}</h2><button type="button" className="button button-quiet" onClick={() => void score(draft)}><RefreshCw size={14} /> {t("다시 계산", "Recalculate")}</button></div>
      <p className="season-note">{t("항목마다 1위를 만점으로 놓고 비례해서 점수를 매겨요. 내 페이지에 한 투표·팔로우·방문은 빼고, 팔로우·방문은 회원 한 명당 한 번만 셉니다.", "Each measure is scaled to its leader. Self-actions don't count; follows and visits count once per member.")}</p>
      {rows === undefined ? <p>{t("계산 중…", "Calculating…")}</p> : rows.length === 0 ? <p className="season-note">{t("아직 참가한 작가가 없어요.", "No entries yet.")}</p> :
        <table className="season-table"><thead><tr><th>#</th><th>{t("작가", "Artist")}</th><th className="num">{t("점수", "Score")}</th><th className="num wide-only">{t("투표", "Votes")}</th><th className="num wide-only">{t("팔로우", "Follows")}</th><th className="num wide-only">{t("방문", "Visits")}</th><th>{t("심사상", "Juried award")}</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={row.uid}><td>{index + 1}</td><td><Link className="text-link" href={`/artist/${row.slug}`}>{row.name}</Link></td><td className="num">{row.score}</td><td className="num wide-only">{row.votes}</td><td className="num wide-only">{row.follows}</td><td className="num wide-only">{row.visits}</td>
            <td><select value={awardOf(row.slug)} onChange={e => setAward(row.slug, e.target.value as "special" | "excellence" | "")}><option value="">—</option><option value="special">{t("특별상", "Special")}</option><option value="excellence">{t("우수상", "Excellence")}</option></select></td></tr>)}</tbody></table>}
      {rows && rows.length > 0 && <div className="season-actions">
        <span className="season-note">{t(`1~3등(심사상 받은 작가 빼고): ${topThree.map(slug => rows.find(r => r.slug === slug)?.name).join(", ") || "—"}`, `Top 3 (excluding juried winners): ${topThree.map(slug => rows.find(r => r.slug === slug)?.name).join(", ") || "—"}`)}</span>
        <button type="button" className="button button-quiet" disabled={busy} onClick={() => void save({ results: { ...draft.results, top: topThree }, resultsPublished: false })}>{t("결과 저장 (공개 안 함)", "Save results (hidden)")}</button>
        <button type="button" className="button button-blue" disabled={busy || topThree.length === 0} onClick={() => { if (window.confirm(t("결과를 사이트에 공개할까요?", "Publish the results on the site?"))) void save({ results: { ...draft.results, top: topThree }, resultsPublished: true }); }}>{t("결과 공개", "Publish results")}</button>
        {draft.resultsPublished && <button type="button" className="button button-quiet" disabled={busy} onClick={() => void save({ resultsPublished: false })}>{t("결과 내리기", "Hide results")}</button>}
      </div>}
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}

function CodeManager({ t }: { t: T }) {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [form, setForm] = useState<InviteCode>({ code: "", label: "", active: true, maxUses: 100, uses: 0, endsOn: "" });
  const [message, setMessage] = useState("");
  const load = useCallback(async () => { if (db) setCodes(await inviteStore(db).codes().catch(() => [])); }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(code: InviteCode, isNew: boolean) {
    if (!db) return;
    if (!validCode(code.code)) { setMessage(t("코드는 영문 대문자·숫자·하이픈 5~24자로 넣어 주세요.", "Use 5–24 capitals, digits or hyphens.")); return; }
    try { await inviteStore(db).saveCode(code, isNew); setMessage(t("저장했어요.", "Saved.")); if (isNew) setForm({ ...form, code: "", label: "" }); await load(); }
    catch { setMessage(t("저장하지 못했어요. 이미 있는 코드이거나 권한이 없을 수 있어요.", "Couldn't save. The code may exist already, or check your access.")); }
  }
  return <section className="admin-tool season-block">
    <h2>{t("초대코드", "Invite codes")}</h2>
    <p className="season-note">{t(`코드로 가입한 새 계정(가입 ${inviteRules.newAccountDays}일 안)은 ${inviteRules.trialDays}일 동안 멤버 도구를 써요. 자동 결제는 없어요. 가입 링크: /invite?code=코드`, `New accounts (within ${inviteRules.newAccountDays} days) get ${inviteRules.trialDays} days of member tools. No auto payment. Link: /invite?code=CODE`)}</p>
    <form onSubmit={e => { e.preventDefault(); void save(form, true); }}>
      <label>{t("코드", "Code")}<input value={form.code} onChange={e => setForm({ ...form, code: normalizeCode(e.target.value) })} placeholder="UAU-OPEN" /></label>
      <label>{t("메모 (어디에 쓰는 코드인지)", "Note")}<input value={form.label} maxLength={80} onChange={e => setForm({ ...form, label: e.target.value })} /></label>
      <label>{t("최대 사용 수", "Max uses")}<input type="number" min={1} max={10000} value={form.maxUses} onChange={e => setForm({ ...form, maxUses: Number(e.target.value) })} /></label>
      <label>{t("마지막 날 (비우면 계속)", "Last day (blank = no end)")}<input type="date" value={form.endsOn} onChange={e => setForm({ ...form, endsOn: e.target.value })} /></label>
      <button type="submit" className="button button-blue">{t("코드 만들기", "Create code")}</button>
    </form>
    {codes.map(code => <div className="admin-notification-row" key={code.code}><span className={code.active ? "read-state" : "revoked-state"}>{code.active ? t("사용 중", "on") : t("멈춤", "off")}</span><div><strong>{code.code}</strong><small>{code.label} · {code.uses}/{code.maxUses}{code.endsOn ? ` · ~${code.endsOn}` : ""}</small></div><button type="button" onClick={() => void save({ ...code, active: !code.active }, false)}>{code.active ? t("멈추기", "Stop") : t("다시 켜기", "Turn on")}</button></div>)}
    {message && <p role="status">{message}</p>}
  </section>;
}
