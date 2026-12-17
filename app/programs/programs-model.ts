// Monthly theme challenge and weekly open studio: who may take part, how the
// fair draw works, and the notice it posts. Kept free of Firebase imports so
// the node tests can load it directly. firestore.rules checks the same limits.
import { kstDay, kstMonth, kstWeek } from "../community/activity-model";

export type ProgramKind = "challenge" | "studio";

/** Credits each drawn artist receives. */
export const programReward = 3;
export const challengeWinners = 3;
/** The open studio draws one or two each week; the team chooses which. */
export const studioWinnersMax = 2;
export const studioMinPhotos = 3;
export const studioMaxPhotos = 8;

export const programLimits = { title: 80, note: 1000, theme: 40, prompt: 600, medium: 80 } as const;

const day = 24 * 60 * 60 * 1000;

export const challengeEntryId = (month: string, uid: string) => `${month}_${uid}`;
export const drawId = (kind: ProgramKind, period: string) => `${kind}_${period}`;

export const isMonthKey = (value: unknown): value is string => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export const isWeekKey = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && kstWeek(new Date(`${value}T12:00:00+09:00`)) === value;

/** The month before, as "YYYY-MM". */
export function previousMonth(month: string) {
  const [year, mon] = month.split("-").map(Number);
  return mon === 1 ? `${year - 1}-12` : `${year}-${String(mon - 1).padStart(2, "0")}`;
}

/** The Monday a week before, as "YYYY-MM-DD". */
export function previousWeek(week: string) {
  return kstWeek(new Date(new Date(`${week}T12:00:00+09:00`).getTime() - 7 * day));
}

/** A week runs Monday 00:00 to the next Monday 00:00, Korean time. */
export function weekRange(week: string) {
  const start = new Date(`${week}T00:00:00+09:00`);
  return { start, end: new Date(start.getTime() + 7 * day) };
}

export function inWeek(at: Date | null | undefined, week: string) {
  if (!at) return false;
  const { start, end } = weekRange(week);
  return at.getTime() >= start.getTime() && at.getTime() < end.getTime();
}

/** "12월 셋째 주" style label for a week key. The week belongs to the month its Thursday is in. */
export function weekLabel(week: string, locale: "ko" | "en" = "ko") {
  const thursday = new Date(new Date(`${week}T12:00:00+09:00`).getTime() + 3 * day);
  const month = Number(kstMonth(thursday).slice(5));
  const nth = Math.floor((Number(kstDay(thursday).slice(8)) - 1) / 7) + 1;
  if (locale === "en") return `Week ${nth} of ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month - 1]}`;
  return `${month}월 ${["첫째", "둘째", "셋째", "넷째", "다섯째"][nth - 1]} 주`;
}

export function monthLabel(month: string, locale: "ko" | "en" = "ko") {
  const [year, mon] = month.split("-").map(Number);
  if (locale === "en") return `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][mon - 1]} ${year}`;
  return `${year}년 ${mon}월`;
}

export type StudioDraft = { title: string; note?: string; videoUrl?: string; coverUrl?: string; photos?: string[] };

const httpsUrl = (value: unknown) => typeof value === "string" && /^https:\/\/\S+$/.test(value);

/** A process post is a video with its cover frame, or three photos or more. */
export function normalizeStudioDraft(draft: StudioDraft) {
  const title = (draft.title || "").trim();
  const note = (draft.note || "").trim();
  if (!title || title.length > programLimits.title) throw new Error("title");
  if (note.length > programLimits.note) throw new Error("note");
  const photos = (draft.photos || []).filter(httpsUrl);
  if (photos.length > studioMaxPhotos) throw new Error("photos");
  const video = httpsUrl(draft.videoUrl) && httpsUrl(draft.coverUrl);
  if (!video && photos.length < studioMinPhotos) throw new Error("media");
  return { title, note, videoUrl: video ? draft.videoUrl! : "", coverUrl: video ? draft.coverUrl! : photos[0], photos };
}

export type EntryDraft = { title: string; note?: string; year?: string; medium?: string; imageUrl: string };

export function normalizeEntryDraft(draft: EntryDraft) {
  const title = (draft.title || "").trim();
  const note = (draft.note || "").trim();
  const year = (draft.year || "").trim();
  const medium = (draft.medium || "").trim();
  if (!title || title.length > programLimits.title) throw new Error("title");
  if (note.length > programLimits.note) throw new Error("note");
  if (year && !/^\d{4}$/.test(year)) throw new Error("year");
  if (medium.length > programLimits.medium) throw new Error("medium");
  if (!httpsUrl(draft.imageUrl)) throw new Error("image");
  return { title, note, year, medium };
}

export type Entrant = { uid: string; at?: number };

/** A number from 0 up to 1 from the secure random source, in place of Math.random. */
export function secureRandom(): number {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  return buffer[0] / 4294967296;
}

/**
 * The fair draw. Each artist counts once, however many times they posted
 * (their latest post stands). Artists drawn last time sit this one out,
 * unless too few others took part; then the seats left are drawn from them.
 */
export function drawWinners<T extends Entrant>(entries: T[], resting: string[], count: number, random: () => number = Math.random) {
  const byArtist = new Map<string, T>();
  for (const entry of entries) {
    const current = byArtist.get(entry.uid);
    if (!current || (entry.at ?? 0) > (current.at ?? 0)) byArtist.set(entry.uid, entry);
  }
  const rest = new Set(resting);
  const sortedIds = Array.from(byArtist.keys()).sort();
  const fresh = sortedIds.filter((uid) => !rest.has(uid)).map((uid) => byArtist.get(uid)!);
  const rested = sortedIds.filter((uid) => rest.has(uid)).map((uid) => byArtist.get(uid)!);
  const shuffle = (items: T[]) => {
    const pool = items.slice();
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const swap = Math.min(index, Math.floor(random() * (index + 1)));
      [pool[index], pool[swap]] = [pool[swap], pool[index]];
    }
    return pool;
  };
  const winners = shuffle(fresh).slice(0, count);
  const filledFromRested = winners.length < count && rested.length > 0;
  if (filledFromRested) winners.push(...shuffle(rested).slice(0, count - winners.length));
  return { winners, poolSize: byArtist.size, restedCount: rested.length, filledFromRested };
}

export type NoticeWinner = { name: string; title?: string };

/** The Atelier Board notice for a confirmed draw. */
export function drawNotice(input: {
  kind: ProgramKind;
  period: string;
  theme?: string;
  drawnAt: Date;
  winners: NoticeWinner[];
  poolSize: number;
  restedCount: number;
  filledFromRested: boolean;
  editorAward?: NoticeWinner | null;
}) {
  const date = kstDay(input.drawnAt).split("-").map(Number);
  const when = `${date[0]}년 ${date[1]}월 ${date[2]}일`;
  const line = (winner: NoticeWinner) => `- ${winner.name}${winner.title ? ` 「${winner.title}」` : ""}`;
  if (input.kind === "challenge") {
    const month = Number(input.period.slice(5));
    const title = `[테마 챌린지] ${month}월 '${input.theme || "테마"}' 추첨 결과`;
    const parts = [
      `추첨일: ${when}`,
      `${month}월 테마 '${input.theme || "테마"}'에 참여한 작가 ${input.poolSize}명 가운데 ${input.winners.length}명을 무작위로 뽑았어요.`,
      ["뽑힌 작가", ...input.winners.map(line)].join("\n"),
      `뽑힌 작가에게는 ${programReward} 크레딧을 드렸고, 작품은 U.A.U 메인 표지에 걸려요.`,
    ];
    if (input.editorAward) parts.push(["에디터 상 (UNFRAME 벽 전시)", line(input.editorAward)].join("\n"));
    parts.push(restLine(input));
    parts.push("참여해 주신 모든 작가님께 고마워요. 다음 달 테마도 곧 열려요.");
    return { title, body: parts.filter(Boolean).join("\n\n") };
  }
  const title = `[오픈 스튜디오] ${weekLabel(input.period)} 추첨 결과`;
  const parts = [
    `추첨일: ${when}`,
    `${weekLabel(input.period)}에 작업 과정을 공개한 작가 ${input.poolSize}명 가운데 ${input.winners.length}명을 무작위로 뽑았어요.`,
    ["뽑힌 작가", ...input.winners.map(line)].join("\n"),
    `뽑힌 작가에게는 ${programReward} 크레딧을 드렸고, 작업 과정은 U.A.U 메인에 소개돼요.`,
    restLine(input),
    "작업 영상이나 과정 사진 3장이면 누구나 다음 추첨에 들어가요.",
  ];
  return { title, body: parts.filter(Boolean).join("\n\n") };
}

function restLine(input: { restedCount: number; filledFromRested: boolean }) {
  if (!input.restedCount) return "";
  if (input.filledFromRested) return "지난 추첨에 뽑힌 작가는 한 번 쉬는 것이 원칙이지만, 이번에는 참여한 작가가 적어 남은 자리를 함께 추첨했어요.";
  return "지난 추첨에 뽑힌 작가는 이번에 한 번 쉬었어요.";
}

/** Where the main page features a draw: a challenge for 45 days, an open studio pick for 14. */
export function featureIsFresh(kind: ProgramKind, confirmedAt: Date | null, now: Date) {
  if (!confirmedAt) return false;
  const days = kind === "challenge" ? 45 : 14;
  return now.getTime() - confirmedAt.getTime() < days * day;
}
