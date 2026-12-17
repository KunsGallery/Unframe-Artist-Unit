"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx, type Locale } from "../i18n-shared";
import { ArtImage } from "../components";
import { R2ImageUploader } from "../components/r2-image-uploader";
import { AuthorName } from "../community/community-client";
import { kstMonth } from "../community/activity-model";
import { challengeEntryId, challengeWinners, monthLabel, normalizeEntryDraft, programLimits, programReward } from "../programs/programs-model";
import { ProgramStamp, ProgramsTabs, errorText, readChallenge, readDraw, readEntry, shuffledOnce, useDocument, useProgramViewer, type ChallengeEntry, type Draw } from "../programs/programs-client";

export default function ChallengePage() {
  const { locale } = useLanguage();
  const viewer = useProgramViewer();
  const month = useMemo(() => kstMonth(new Date()), []);
  const challenge = useDocument(["challenges", month], readChallenge);
  const draw = useDocument(["draws", `challenge_${month}`], readDraw);
  const [entries, setEntries] = useState<ChallengeEntry[]>([]);
  const [mine, setMine] = useState<ChallengeEntry | null>(null);
  const [past, setPast] = useState<Draw[]>([]);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));

  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "challenge_entries"), where("month", "==", month), where("hidden", "==", false)), (snapshot) => setEntries(snapshot.docs.map((item) => readEntry(item.id, item.data()))), () => setEntries([]));
  }, [month]);
  useEffect(() => {
    if (!db || !viewer.uid) { setMine(null); return; }
    return onSnapshot(doc(db, "challenge_entries", challengeEntryId(month, viewer.uid)), (snapshot) => setMine(snapshot.exists() ? readEntry(snapshot.id, snapshot.data()) : null), () => setMine(null));
  }, [month, viewer.uid]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "draws"), where("kind", "==", "challenge")), (snapshot) => setPast(snapshot.docs.map((item) => readDraw(item.id, item.data())).filter((item) => item.period !== month).sort((a, b) => b.period.localeCompare(a.period)).slice(0, 12)), () => setPast([]));
  }, [month]);

  const current = challenge.value;
  const open = current?.status === "open";
  const drawnIds = new Set((draw.value?.winners ?? []).map((winner) => winner.entryId || `${month}_${winner.uid}`));
  const ordered = useMemo(() => shuffledOnce(entries, seed), [entries, seed]);
  const award = current?.editorAward ?? null;
  const dot = month.replace("-", ".");

  return <main className="programs-page">
    <ProgramsTabs active="challenge" locale={locale} />
    <header className="programs-hero challenge-hero">
      <div className="programs-hero-meta"><span>U.A.U MONTHLY THEME</span><span>{dot}</span><span>{current ? (open ? tx(locale, "Open for entries", "참여 받는 중") : current.status === "drawn" ? tx(locale, "Drawn", "추첨 완료") : tx(locale, "Closed", "마감")) : tx(locale, "Coming soon", "준비 중")}</span></div>
      <h1 className="challenge-word">{current?.theme || tx(locale, "Next theme", "다음 테마")}</h1>
      <div className="programs-hero-copy">
        <p className="programs-lead">{current?.prompt || tx(locale, "Every month, one word. Any medium, any year: answer it with one work.", "매달 한 단어. 매체도 연도도 상관없이, 작품 한 점으로 답해 주세요.")}</p>
        <ol className="programs-rules">
          <li><b>01</b><span>{tx(locale, "Reviewed U.A.U artists enter one work a month.", "심사를 통과한 U.A.U 작가가 한 달에 한 점씩 참여해요.")}</span></li>
          <li><b>02</b><span>{tx(locale, `At month end, ${challengeWinners} artists are drawn at random for the U.A.U cover and ${programReward} credits each.`, `월말에 ${challengeWinners}명을 무작위로 뽑아 메인 표지에 걸고 ${programReward} 크레딧을 드려요.`)}</span></li>
          <li><b>03</b><span>{tx(locale, "One work is chosen by UNFRAME's director for the editor's award and hung on the UNFRAME wall.", "UNFRAME 대표가 한 점을 골라 에디터 상으로 UNFRAME 벽에 전시해요.")}</span></li>
          <li><b>04</b><span>{tx(locale, "Artists drawn last month sit this draw out. Credits and memberships don't change the odds.", "지난달 뽑힌 작가는 한 번 쉬어요. 크레딧이나 멤버십으로 확률이 바뀌지 않아요.")}</span></li>
        </ol>
      </div>
    </header>

    {draw.value && draw.value.winners.length > 0 && <section className="programs-section" aria-labelledby="drawn-title">
      <div className="programs-section-head"><h2 id="drawn-title">{tx(locale, "Drawn for the cover", "표지에 걸린 작가")}</h2><p>{tx(locale, `Drawn at random from ${draw.value.poolSize} artists.`, `참여 작가 ${draw.value.poolSize}명 가운데 무작위로 뽑았어요.`)}{draw.value.noticePostId && <> <Link href={`/community/${draw.value.noticePostId}`}>{tx(locale, "Read the notice", "추첨 공지 보기")} <ArrowUpRight size={12} /></Link></>}</p></div>
      <div className="challenge-drawn">{draw.value.winners.map((winner) => <article key={winner.uid}>
        <Link href={`/artist/${encodeURIComponent(winner.slug)}`} className="challenge-drawn-frame"><ArtImage src={winner.imageUrl} thumbnailSrc={winner.thumbnailUrl} label={winner.title || winner.name} /><span className="programs-stamp-corner"><ProgramStamp word="DRAWN" line={dot.replace(".", " · ")} size={58} label={tx(locale, "Drawn for the cover", "표지 추첨 당첨")} /></span></Link>
        <strong>{winner.name}</strong><span>{winner.title}</span>
      </article>)}</div>
    </section>}

    {award && <section className="challenge-award" aria-labelledby="award-title">
      <Link href={`/artist/${encodeURIComponent(award.slug)}`} className="challenge-award-frame"><ArtImage src={award.imageUrl} label={award.title || award.name} /></Link>
      <div className="challenge-award-copy">
        <ProgramStamp word="AWARD" line={dot.replace(".", " · ")} size={84} label={tx(locale, "Editor's award", "에디터 상")} />
        <span className="programs-kicker">{tx(locale, "Editor's award · on the UNFRAME wall", "에디터 상 · UNFRAME 벽 전시")}</span>
        <h2 id="award-title">{award.title}</h2>
        <p><AuthorName name={award.name} slug={award.slug} locale={locale} /></p>
        <p className="programs-muted">{tx(locale, "Chosen by UNFRAME's director from this month's entries, and shown on the wall at UNFRAME in Insadong.", "이번 달 참여작 가운데 UNFRAME 대표가 고른 작품이에요. 인사동 UNFRAME 벽에 걸려요.")}</p>
      </div>
    </section>}

    {current && <EntryPanel locale={locale} month={month} open={open} viewer={viewer} mine={mine} />}

    <section className="programs-section" aria-labelledby="entries-title">
      <div className="programs-section-head"><h2 id="entries-title">{tx(locale, `Entries · ${monthLabel(month, "en")}`, `${monthLabel(month)} 참여작`)}</h2><p>{entries.length ? tx(locale, `${entries.length} works, in a new order each visit.`, `${entries.length}점 · 들어올 때마다 순서가 바뀌어요.`) : tx(locale, "The first entry opens the wall.", "첫 작품이 벽을 열어요.")}</p></div>
      {ordered.length > 0 && <div className="challenge-grid">{ordered.map((entry) => <article key={entry.id} className="challenge-card">
        <div className="challenge-card-frame"><ArtImage src={entry.displayImageUrl || entry.imageUrl} thumbnailSrc={entry.thumbnailImageUrl} label={entry.title} />{drawnIds.has(entry.id) && <span className="programs-stamp-corner"><ProgramStamp word="DRAWN" line={dot.replace(".", " · ")} size={46} label={tx(locale, "Drawn", "추첨 당첨")} /></span>}{award?.entryId === entry.id && <span className="programs-stamp-corner is-left"><ProgramStamp word="AWARD" line={dot.replace(".", " · ")} size={46} label={tx(locale, "Editor's award", "에디터 상")} /></span>}</div>
        <h3>{entry.title}</h3>
        <p><AuthorName name={entry.authorName} slug={entry.authorSlug} locale={locale} />{[entry.year, entry.medium].filter(Boolean).length > 0 && <span> · {[entry.year, entry.medium].filter(Boolean).join(", ")}</span>}</p>
        {entry.note && <p className="programs-muted challenge-card-note">{entry.note}</p>}
      </article>)}</div>}
    </section>

    {past.length > 0 && <section className="programs-section" aria-labelledby="past-title">
      <div className="programs-section-head"><h2 id="past-title">{tx(locale, "Past themes", "지난 테마")}</h2></div>
      <ol className="programs-archive">{past.map((item) => <li key={item.id}><span>{item.period.replace("-", ".")}</span><strong>{item.theme}</strong><span>{item.winners.map((winner) => winner.name).join(" · ")}</span>{item.noticePostId ? <Link href={`/community/${item.noticePostId}`} aria-label={tx(locale, "Notice", "공지")}><ArrowUpRight size={14} /></Link> : <i />}</li>)}</ol>
    </section>}
  </main>;
}

function EntryPanel({ locale, month, open, viewer, mine }: { locale: Locale; month: string; open: boolean; viewer: ReturnType<typeof useProgramViewer>; mine: ChallengeEntry | null }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [medium, setMedium] = useState("");
  const [note, setNote] = useState("");
  const [image, setImage] = useState({ imageUrl: "", displayImageUrl: "", thumbnailImageUrl: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startEdit = () => {
    if (mine) { setTitle(mine.title); setYear(mine.year); setMedium(mine.medium); setNote(mine.note); setImage({ imageUrl: mine.imageUrl, displayImageUrl: mine.displayImageUrl || "", thumbnailImageUrl: mine.thumbnailImageUrl || "" }); }
    setError(""); setEditing(true);
  };

  if (viewer.loading) return null;
  if (!viewer.canJoin) {
    if (!open) return null;
    return <aside className="programs-join"><div><span className="programs-kicker">{tx(locale, "Taking part", "참여하기")}</span><h2>{tx(locale, "Open to reviewed U.A.U artists", "심사를 통과한 U.A.U 작가라면 누구나")}</h2><p>{!viewer.uid ? tx(locale, "Sign in with your artist account to enter a work.", "작가 계정으로 로그인하면 작품을 올릴 수 있어요.") : viewer.profile?.accountType === "artist" ? tx(locale, "Finish your profile and pass the crew review to enter. It's free.", "프로필을 채우고 크루 심사를 통과하면 참여할 수 있어요. 무료예요.") : tx(locale, "The challenge is for artist accounts.", "챌린지는 작가 계정으로 참여해요.")}</p></div><Link className="button button-blue" href={!viewer.uid ? "/login" : "/dashboard/start"}>{!viewer.uid ? tx(locale, "Sign in", "로그인") : tx(locale, "Profile steps", "프로필 채우기")}</Link></aside>;
  }

  if (mine && !editing) return <aside className="programs-join is-mine">
    <div className="programs-join-thumb"><ArtImage src={mine.thumbnailImageUrl || mine.displayImageUrl || mine.imageUrl} label={mine.title} /></div>
    <div><span className="programs-kicker">{tx(locale, "Your entry this month", "이번 달 내 참여작")}</span><h2>{mine.title}</h2><p>{open ? tx(locale, "You're in the month-end draw. You can change or withdraw it until the challenge closes.", "월말 추첨에 들어가 있어요. 마감 전까지 바꾸거나 내릴 수 있어요.") : tx(locale, "Entries are closed for this month.", "이번 달 참여는 마감됐어요.")}</p>
      {open && <div className="programs-actions"><button type="button" className="button button-quiet" onClick={startEdit}><Pencil size={14} /> {tx(locale, "Change", "바꾸기")}</button><button type="button" className="button button-quiet" disabled={busy} onClick={async () => { if (!db || !window.confirm(tx(locale, "Withdraw your entry?", "참여작을 내릴까요?"))) return; setBusy(true); try { await deleteDoc(doc(db, "challenge_entries", mine.id)); } catch (problem) { setError(errorText(locale, problem)); } finally { setBusy(false); } }}><Trash2 size={14} /> {tx(locale, "Withdraw", "내리기")}</button></div>}
      {error && <p role="alert" className="programs-error">{error}</p>}
    </div>
  </aside>;

  if (!open) return null;
  if (!editing) return <aside className="programs-join"><div><span className="programs-kicker">{tx(locale, "Taking part", "참여하기")}</span><h2>{tx(locale, "Answer the theme with one work", "작품 한 점으로 테마에 답해 주세요")}</h2><p>{tx(locale, "An old work that fits counts too. One entry a month.", "테마에 맞는다면 예전 작품도 괜찮아요. 한 달에 한 점이에요.")}</p></div><button type="button" className="button button-blue" onClick={startEdit}>{tx(locale, "Enter a work", "작품 올리기")}</button></aside>;

  const submit = async () => {
    if (!db || !viewer.uid) return;
    setError("");
    let clean;
    try { clean = normalizeEntryDraft({ title, note, year, medium, imageUrl: image.imageUrl }); } catch (problem) { setError(errorText(locale, problem)); return; }
    setBusy(true);
    const reference = doc(db, "challenge_entries", challengeEntryId(month, viewer.uid));
    const media = { imageUrl: image.imageUrl, displayImageUrl: image.displayImageUrl || "", thumbnailImageUrl: image.thumbnailImageUrl || "" };
    try {
      const exists = mine ? true : (await getDoc(reference)).exists();
      if (exists) await updateDoc(reference, { ...clean, ...media, updatedAt: serverTimestamp() });
      else await setDoc(reference, { month, uid: viewer.uid, authorName: viewer.authorName, authorSlug: viewer.authorSlug, ...clean, ...media, hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setEditing(false);
    } catch (problem) { setError(errorText(locale, problem)); } finally { setBusy(false); }
  };

  return <form className="programs-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
    <div className="programs-form-media"><R2ImageUploader value={image.displayImageUrl || image.imageUrl} assetType="work" entityId={`challenge-${month}`} label={tx(locale, "Work image", "작품 이미지")} description={tx(locale, "The image drawn for the cover.", "표지에 걸릴 수 있는 이미지예요.")} onChange={(url, variants) => setImage({ imageUrl: url, displayImageUrl: variants?.displayImageUrl || "", thumbnailImageUrl: variants?.thumbnailImageUrl || "" })} /></div>
    <div className="programs-form-fields">
      <label>{tx(locale, "Title", "작품 제목")}<input value={title} maxLength={programLimits.title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <div className="programs-form-pair"><label>{tx(locale, "Year", "제작 연도")}<input value={year} inputMode="numeric" maxLength={4} placeholder="2026" onChange={(event) => setYear(event.target.value.replace(/\D/g, ""))} /></label><label>{tx(locale, "Medium", "재료")}<input value={medium} maxLength={programLimits.medium} onChange={(event) => setMedium(event.target.value)} /></label></div>
      <label>{tx(locale, "How it answers the theme (optional)", "테마와 닿는 지점 (선택)")}<textarea value={note} rows={4} maxLength={programLimits.note} onChange={(event) => setNote(event.target.value)} /></label>
      {error && <p role="alert" className="programs-error">{error}</p>}
      <div className="programs-actions"><button type="submit" className="button button-blue" disabled={busy}>{busy ? tx(locale, "Saving…", "저장 중…") : mine ? tx(locale, "Save changes", "바꾼 내용 저장") : tx(locale, "Enter the challenge", "챌린지에 참여하기")}</button><button type="button" className="button button-quiet" onClick={() => setEditing(false)}>{tx(locale, "Cancel", "취소")}</button></div>
    </div>
  </form>;
}
