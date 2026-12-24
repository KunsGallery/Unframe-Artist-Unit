"use client";

// What the admin's "draw and confirm" button does. Every step can be run again:
// a draw is written once, each prize has its own ledger entry id, and the notice
// is posted only while the draw has none.
import { collection, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore } from "firebase/firestore";
import { challengeWinners, drawId, drawNotice, drawWinners, inWeek, previousMonth, previousWeek, programReward, secureRandom, type ProgramKind } from "./programs-model";
import { importEntryId, importGrantRef, importOrbs } from "../join-import/model";
import { readChallenge, readDraw, readEntry, readStudio, type Draw, type DrawWinner } from "./programs-client";

export async function restingFor(firestore: Firestore, kind: ProgramKind, period: string) {
  const previous = await getDoc(doc(firestore, "draws", drawId(kind, kind === "challenge" ? previousMonth(period) : previousWeek(period))));
  return previous.exists() ? readDraw(previous.id, previous.data()).winners.map((winner) => winner.uid) : [];
}

export async function challengePool(firestore: Firestore, month: string) {
  const snapshot = await getDocs(query(collection(firestore, "challenge_entries"), where("month", "==", month)));
  return snapshot.docs.map((item) => readEntry(item.id, item.data()));
}

export async function studioPool(firestore: Firestore, week: string) {
  const snapshot = await getDocs(collection(firestore, "studio_posts"));
  return snapshot.docs.map((item) => readStudio(item.id, item.data())).filter((post) => inWeek(post.createdAt, week));
}

/** Draws the winners, records the draw and puts it on the main page. Then the prizes and the notice follow. */
export async function confirmDraw(firestore: Firestore, by: string, kind: ProgramKind, period: string, count: number) {
  const id = drawId(kind, period);
  if ((await getDoc(doc(firestore, "draws", id))).exists()) throw new Error("이미 확정된 추첨이에요.");
  const resting = await restingFor(firestore, kind, period);
  let theme = "";
  let candidates: Array<{ uid: string; at: number; winner: DrawWinner }>;
  if (kind === "challenge") {
    const challenge = await getDoc(doc(firestore, "challenges", period));
    theme = challenge.exists() ? readChallenge(challenge.id, challenge.data()).theme : "";
    candidates = (await challengePool(firestore, period)).filter((entry) => !entry.hidden).map((entry) => ({
      uid: entry.uid, at: entry.createdAt?.getTime() ?? 0,
      winner: { uid: entry.uid, name: entry.authorName, slug: entry.authorSlug, title: entry.title, imageUrl: entry.displayImageUrl || entry.imageUrl, thumbnailUrl: entry.thumbnailImageUrl || "", entryId: entry.id },
    }));
  } else {
    candidates = (await studioPool(firestore, period)).filter((post) => !post.hidden).map((post) => ({
      uid: post.uid, at: post.createdAt?.getTime() ?? 0,
      winner: { uid: post.uid, name: post.authorName, slug: post.authorSlug, title: post.title, imageUrl: post.coverUrl, video: Boolean(post.videoUrl), postId: post.id },
    }));
  }
  if (!candidates.length) throw new Error("참여한 작가가 없어 추첨할 수 없어요.");
  const result = drawWinners(candidates, resting, kind === "challenge" ? challengeWinners : count, secureRandom);
  const record = {
    kind, period, theme,
    winners: result.winners.map((item) => item.winner),
    poolSize: result.poolSize, restedCount: result.restedCount, filledFromRested: result.filledFromRested,
    by, confirmedAt: serverTimestamp(),
  };
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "draws", id), record);
  batch.set(doc(firestore, "program_feature", kind), { ...record, drawId: id });
  if (kind === "challenge") batch.set(doc(firestore, "challenges", period), { status: "drawn", updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
  const saved = await getDoc(doc(firestore, "draws", id));
  return readDraw(saved.id, saved.data()!);
}

/** Prize credits for each winner. Safe to press again: a paid winner is skipped. */
export async function grantDrawCredits(firestore: Firestore, by: string, draw: Draw) {
  const reason = draw.kind === "challenge" ? "challenge_draw" : "studio_draw";
  let paid = 0;
  for (const winner of draw.winners) {
    const entryId = `${draw.id}_${winner.uid}`;
    if ((await getDoc(doc(firestore, "credit_ledger", entryId))).exists()) continue;
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, "credit_ledger", entryId), { uid: winner.uid, delta: programReward, reason, note: draw.kind === "challenge" ? `${draw.period} 테마 챌린지` : `${draw.period} 주 오픈 스튜디오`, ref: draw.id, by, createdAt: serverTimestamp() });
    batch.set(doc(firestore, "credit_wallets", winner.uid), { balance: increment(programReward), lastEntry: entryId, updatedAt: serverTimestamp() }, { merge: true });
    await batch.commit();
    paid += 1;
  }
  return paid;
}

export async function unpaidWinners(firestore: Firestore, draw: Draw) {
  const checks = await Promise.all(draw.winners.map(async (winner) => ((await getDoc(doc(firestore, "credit_ledger", `${draw.id}_${winner.uid}`))).exists() ? null : winner.uid)));
  return checks.filter((uid): uid is string => Boolean(uid));
}

/** Posts the result to the Atelier Board as a U.A.U notice, once. */
export async function postDrawNotice(firestore: Firestore, by: string, draw: Draw) {
  if (draw.noticePostId) return draw.noticePostId;
  let editorAward = null;
  if (draw.kind === "challenge") {
    const challenge = await getDoc(doc(firestore, "challenges", draw.period));
    const award = challenge.exists() ? readChallenge(challenge.id, challenge.data()).editorAward : null;
    if (award) editorAward = { name: award.name, title: award.title };
  }
  const notice = drawNotice({ kind: draw.kind, period: draw.period, theme: draw.theme, drawnAt: draw.confirmedAt ?? new Date(), winners: draw.winners, poolSize: draw.poolSize, restedCount: draw.restedCount, filledFromRested: draw.filledFromRested, editorAward });
  const post = doc(collection(firestore, "community_posts"));
  await setDoc(post, { authorUid: by, authorName: "UNFRAME", authorSlug: "", board: "notice", title: notice.title, body: notice.body, commentCount: 0, reportCount: 0, pinned: false, hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await updateDoc(doc(firestore, "draws", draw.id), { noticePostId: post.id });
  await setDoc(doc(firestore, "program_feature", draw.kind), { noticePostId: post.id }, { merge: true });
  return post.id;
}

/** UNFRAME adds credits by hand, with a note saying why. */
export async function grantCredits(firestore: Firestore, by: string, uid: string, amount: number, note: string) {
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) throw new Error("1에서 100 사이로 적어 주세요.");
  const entry = doc(collection(firestore, "credit_ledger"));
  const batch = writeBatch(firestore);
  batch.set(entry, { uid, delta: amount, reason: "admin_grant", note: note.trim().slice(0, 200), ref: "", by, createdAt: serverTimestamp() });
  batch.set(doc(firestore, "credit_wallets", uid), { balance: increment(amount), lastEntry: entry.id, updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}

/** Artists who finished the join import and have not had their Orbs yet. Artist accounts only. */
export async function unpaidImports(firestore: Firestore, uids: string[]) {
  const checks = await Promise.all(Array.from(new Set(uids)).map(async (uid) => {
    const [paid, artist] = await Promise.all([getDoc(doc(firestore, "credit_ledger", importEntryId(uid))), getDoc(doc(firestore, "users", uid))]);
    if (paid.exists() || artist.data()?.accountType !== "artist") return null;
    return { uid, name: String(artist.data()?.artistName || artist.data()?.displayName || uid) };
  }));
  return checks.filter((item): item is { uid: string; name: string } => Boolean(item));
}

/** Thanks one artist for the join import. The fixed entry id makes a second one impossible. */
export async function grantImportOrbs(firestore: Firestore, by: string, uid: string) {
  const entryId = importEntryId(uid);
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "credit_ledger", entryId), { uid, delta: importOrbs, reason: "admin_grant", note: "join 정보 불러오기 선물", ref: importGrantRef, by, createdAt: serverTimestamp() });
  batch.set(doc(firestore, "credit_wallets", uid), { balance: increment(importOrbs), lastEntry: entryId, updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}
