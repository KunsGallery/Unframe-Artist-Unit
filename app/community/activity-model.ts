// Activity score, activity marks and the editor-pick ledger.
// Pure functions only: the admin page reads Firestore, calls activityScore() for each artist and saves the result.
//
// Activity score (90 days, 100) + community score (30 days, 20) = 120.
//   steady 25 · cheers 10 · visits 10 · new exhibitions 25 · new works 15 · offline 10 · artist note 5
//   community 20: posts 6 · comments 6 · comments received 5 · poll votes 3
// Four activity marks, filled by activity and emptied again when it stops:
//   work      a new exhibition, or 5 new works from this year or last year, in 90 days
//   steady    8 of the last 13 weeks with something new or changed
//   meet      an offline talk, meet-up or critique in 90 days (recorded by UNFRAME)
//   community 10 or more of the 20 community points in the last 30 days

export const activityWindowDays = 90;
export const communityWindowDays = 30;
export const activityMax = 100;
export const communityMax = 20;
export const scoreMax = activityMax + communityMax;

export const activityParts = [
  { id: "steady", max: 25, en: "Steady", ko: "꾸준함" },
  { id: "cheers", max: 10, en: "Cheers", ko: "응원" },
  { id: "visits", max: 10, en: "Visits", ko: "방문" },
  { id: "exhibitions", max: 25, en: "New exhibitions", ko: "새 전시" },
  { id: "works", max: 15, en: "New works", ko: "새 작품" },
  { id: "offline", max: 10, en: "Offline", ko: "오프라인" },
  { id: "note", max: 5, en: "Artist note", ko: "작가노트" },
] as const;
export type ActivityPartId = (typeof activityParts)[number]["id"];

export const communityParts = [
  { id: "posts", max: 6, en: "Posts", ko: "게시글" },
  { id: "comments", max: 6, en: "Comments", ko: "댓글" },
  { id: "received", max: 5, en: "Comments received", ko: "받은 댓글" },
  { id: "votes", max: 3, en: "Poll votes", ko: "투표 참여" },
] as const;
export type CommunityPartId = (typeof communityParts)[number]["id"];

export const activityMarkSlots = [
  { id: "work", en: "Work", ko: "작업", ruleEn: "A new exhibition, or 5 new works from this year or last year, in 90 days.", ruleKo: "90일 안에 새 전시 1건, 또는 올해·작년 작품 5점을 처음 올렸어요." },
  { id: "steady", en: "Steady", ko: "꾸준함", ruleEn: "Something new or changed in 8 of the last 13 weeks.", ruleKo: "최근 13주 가운데 8주 이상 무언가 새로 올리거나 고쳤어요." },
  { id: "meet", en: "Meet", ko: "만남", ruleEn: "Came to a talk, meet-up or critique in 90 days.", ruleKo: "90일 안에 아티스트 토크, 모임, 크리틱에 한 번 이상 왔어요." },
  { id: "community", en: "Community", ko: "커뮤니티", ruleEn: "10 or more community points in the last 30 days.", ruleKo: "최근 30일 커뮤니티 점수가 20점 중 10점 이상이에요." },
] as const;
export type ActivityMarkId = (typeof activityMarkSlots)[number]["id"];
export type ActivityMarks = Record<ActivityMarkId, boolean>;

/** Boards whose posts earn points. Notices and opportunity posts do not. */
export const scoredBoards = ["note", "ask", "critique", "poll"];

const day = 24 * 60 * 60 * 1000;
const kstOffset = 9 * 60 * 60 * 1000;

/** "YYYY-MM-DD" in Korean time. */
export function kstDay(at: Date) {
  return new Date(at.getTime() + kstOffset).toISOString().slice(0, 10);
}

/** Monday of the Korean-time week, as "YYYY-MM-DD". */
export function kstWeek(at: Date) {
  const local = new Date(at.getTime() + kstOffset);
  const weekday = (local.getUTCDay() + 6) % 7;
  return new Date(local.getTime() - weekday * day).toISOString().slice(0, 10);
}

/** "YYYY-MM" in Korean time, the key of a month's editor picks. */
export function kstMonth(at: Date) {
  return kstDay(at).slice(0, 7);
}

function within(at: Date | null | undefined, now: Date, days: number) {
  return Boolean(at) && at!.getTime() <= now.getTime() + day && at!.getTime() > now.getTime() - days * day;
}

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

export type LedgerWork = { seenAt: string; sig: string };
export type ActivityLedger = {
  /** Work id → when this calculation first saw it ("baseline" for works that were there at the first run). */
  works: Record<string, LedgerWork>;
  /** Week keys with any activity, the last 13 kept. */
  activeWeeks: string[];
  startedAt: string;
};

export type ScoreWork = { id: string; title?: string; year?: string };
export type ScoreExhibition = { id: string; year?: string; month?: string; day?: string; eventDate?: string; category?: string };
export type ScoreEngagement = { actorUid: string; action: string; targetType: string; targetId: string; at: Date | null; active?: boolean };
export type ScorePost = { id: string; authorUid: string; authorName?: string; authorSlug?: string; board: string; hidden?: boolean; createdAt: Date | null };
export type ScoreComment = { id: string; postId: string; authorUid: string; authorName?: string; authorSlug?: string; body?: string; hidden?: boolean; createdAt: Date | null };
export type ScoreVote = { postId: string; uid: string; createdAt: Date | null };

export type CommunityData = {
  posts: ScorePost[];
  comments: ScoreComment[];
  votes: ScoreVote[];
  /** When each account was created, to leave out reactions from accounts younger than 30 days. */
  accountCreated: Record<string, Date | null>;
};

export type ActivityInput = {
  now: Date;
  uid: string;
  slug: string;
  works: ScoreWork[];
  exhibitions: ScoreExhibition[];
  statement?: string;
  profileUpdatedAt?: Date | null;
  engagements: ScoreEngagement[];
  /** Offline attendance recorded by UNFRAME, "YYYY-MM-DD". */
  offlineDates: string[];
  ledger?: ActivityLedger | null;
  community: CommunityData;
  /** When the artist entered a theme challenge or shared an open studio post. Each counts toward steady weeks. */
  programDates?: Date[];
};

export type CommunityResult = Record<CommunityPartId, number> & { total: number };
export type ActivityResult = {
  parts: Record<ActivityPartId, number>;
  activity: number;
  community: CommunityResult;
  total: number;
  marks: ActivityMarks;
  counts: { newWorks: number; newExhibitions: number; activeWeeks: number; cheers: number; visitors: number; offline: number };
  ledger: ActivityLedger;
};

const isTeam = (name?: string, slug?: string) => name === "UNFRAME" && !slug;

function workSig(work: ScoreWork) {
  return `${(work.title || "").toLowerCase().replace(/\s+/g, " ").trim()}|${(work.year || "").trim()}`;
}

function exhibitionDate(entry: ScoreExhibition): Date | null {
  if (entry.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(entry.eventDate)) return new Date(`${entry.eventDate}T00:00:00+09:00`);
  if (!/^\d{4}$/.test(entry.year || "") || !/^\d{1,2}$/.test(entry.month || "")) return null;
  const dd = /^\d{1,2}$/.test(entry.day || "") ? entry.day!.padStart(2, "0") : "01";
  return new Date(`${entry.year}-${entry.month!.padStart(2, "0")}-${dd}T00:00:00+09:00`);
}

const showCategories = new Set(["solo", "group", "art-fair"]);

/** Exhibitions held from 90 days ago to 30 days ahead. Education, awards and residencies are not shows. */
export function recentExhibitions(entries: ScoreExhibition[], now: Date) {
  return entries.filter((entry) => {
    if (entry.category && !showCategories.has(entry.category)) return false;
    const at = exhibitionDate(entry);
    return Boolean(at) && at!.getTime() > now.getTime() - activityWindowDays * day && at!.getTime() <= now.getTime() + 30 * day;
  });
}

/** Community points over the last 30 days, with the guards from the community plan. */
export function communityScore(uid: string, data: CommunityData, now: Date): CommunityResult {
  const postById = new Map(data.posts.map((post) => [post.id, post]));
  const recent = (at: Date | null) => within(at, now, communityWindowDays);
  const visibleComments = data.comments.filter((comment) => !comment.hidden && !isTeam(comment.authorName, comment.authorSlug));

  // Posts: 3 points each, only once another artist has answered, 2 a week at most.
  const answered = new Set(visibleComments.filter((comment) => comment.authorUid !== uid).map((comment) => comment.postId));
  const perWeek = new Map<string, number>();
  let postCount = 0;
  for (const post of [...data.posts].sort(byTime)) {
    if (post.authorUid !== uid || post.hidden || !scoredBoards.includes(post.board) || !recent(post.createdAt) || !answered.has(post.id)) continue;
    const week = kstWeek(post.createdAt!);
    if ((perWeek.get(week) ?? 0) >= 2) continue;
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
    postCount += 1;
  }

  // Comments: 1 point each on another artist's post, 20 characters or more,
  // 3 a day, 1 a day on the same post, 2 a week between the same two artists.
  const perDay = new Map<string, number>();
  const perPostDay = new Set<string>();
  const perPair = new Map<string, number>();
  let commentCount = 0;
  for (const comment of [...visibleComments].sort(byTime)) {
    if (comment.authorUid !== uid || !recent(comment.createdAt)) continue;
    const post = postById.get(comment.postId);
    if (!post || post.hidden || post.authorUid === uid || isTeam(post.authorName, post.authorSlug)) continue;
    if ((comment.body || "").trim().length < 20) continue;
    const dayKey = kstDay(comment.createdAt!);
    const postDay = `${comment.postId}|${dayKey}`;
    const pair = `${post.authorUid}|${kstWeek(comment.createdAt!)}`;
    if ((perDay.get(dayKey) ?? 0) >= 3 || perPostDay.has(postDay) || (perPair.get(pair) ?? 0) >= 2) continue;
    perDay.set(dayKey, (perDay.get(dayKey) ?? 0) + 1);
    perPostDay.add(postDay);
    perPair.set(pair, (perPair.get(pair) ?? 0) + 1);
    commentCount += 1;
  }

  // Comments received: 1 point per person per post, from accounts at least 30 days old.
  const received = new Set<string>();
  for (const comment of visibleComments) {
    if (comment.authorUid === uid || !recent(comment.createdAt)) continue;
    const post = postById.get(comment.postId);
    if (!post || post.hidden || post.authorUid !== uid || post.board === "notice") continue;
    const created = data.accountCreated[comment.authorUid];
    if (!created || comment.createdAt!.getTime() - created.getTime() < communityWindowDays * day) continue;
    received.add(`${comment.authorUid}|${comment.postId}`);
  }

  // Votes: 1 point each on another artist's poll.
  const votes = data.votes.filter((vote) => {
    const post = postById.get(vote.postId);
    return vote.uid === uid && recent(vote.createdAt) && post && !post.hidden && post.authorUid !== uid;
  }).length;

  const result = {
    posts: clamp(postCount * 3, 6),
    comments: clamp(commentCount, 6),
    received: clamp(received.size, 5),
    votes: clamp(votes, 3),
  };
  return { ...result, total: result.posts + result.comments + result.received + result.votes };
}

function byTime(a: { createdAt: Date | null }, b: { createdAt: Date | null }) {
  return (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
}

export function activityScore(input: ActivityInput): ActivityResult {
  const { now, uid } = input;
  const nowIso = now.toISOString();
  const firstRun = !input.ledger;
  const ledger: ActivityLedger = {
    works: { ...(input.ledger?.works ?? {}) },
    activeWeeks: [...(input.ledger?.activeWeeks ?? [])],
    startedAt: input.ledger?.startedAt ?? nowIso,
  };
  const weeks = new Set(ledger.activeWeeks);
  const thisWeek = kstWeek(now);

  // New works: first seen by this calculation in 90 days, made this year or last year,
  // and not the same title and year as a work seen before (a re-upload). A new photo keeps the id, so it never counts.
  const knownSigs = new Set(Object.values(ledger.works).map((entry) => entry.sig));
  for (const work of input.works) {
    if (ledger.works[work.id]) continue;
    const sig = workSig(work);
    const reupload = knownSigs.has(sig) && sig !== "|";
    ledger.works[work.id] = { seenAt: firstRun ? "baseline" : reupload ? "reupload" : nowIso, sig };
    knownSigs.add(sig);
    if (!firstRun) weeks.add(thisWeek);
  }
  const year = Number(kstDay(now).slice(0, 4));
  const currentIds = new Set(input.works.map((work) => work.id));
  const newWorks = input.works.filter((work) => {
    const seen = ledger.works[work.id];
    if (!seen || !/^\d{4}-/.test(seen.seenAt) || !within(new Date(seen.seenAt), now, activityWindowDays)) return false;
    const made = Number((work.year || "").slice(0, 4));
    return currentIds.has(work.id) && (made === year || made === year - 1);
  }).length;

  const exhibitions = recentExhibitions(input.exhibitions, now).length;

  if (within(input.profileUpdatedAt, now, activityWindowDays)) weeks.add(kstWeek(input.profileUpdatedAt!));
  for (const post of input.community.posts) if (post.authorUid === uid && within(post.createdAt, now, activityWindowDays)) weeks.add(kstWeek(post.createdAt!));
  for (const comment of input.community.comments) if (comment.authorUid === uid && within(comment.createdAt, now, activityWindowDays)) weeks.add(kstWeek(comment.createdAt!));
  for (const at of input.programDates ?? []) if (within(at, now, activityWindowDays)) weeks.add(kstWeek(at));
  const oldest = kstWeek(new Date(now.getTime() - 12 * 7 * day));
  ledger.activeWeeks = Array.from(weeks).filter((week) => week >= oldest && week <= thisWeek).sort();

  const others = input.engagements.filter((event) => event.actorUid !== uid && event.active !== false && within(event.at, now, activityWindowDays));
  const cheers = new Set(others.filter((event) => ["like", "save", "follow"].includes(event.action)).map((event) => event.actorUid)).size;
  const visitors = new Set(others.filter((event) => event.action === "view").map((event) => event.actorUid)).size;
  const offline = input.offlineDates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && within(new Date(`${date}T12:00:00+09:00`), now, activityWindowDays)).length;

  const parts: Record<ActivityPartId, number> = {
    steady: Math.round((ledger.activeWeeks.length / 13) * 25),
    cheers: clamp(cheers, 10),
    visits: clamp(Math.ceil(visitors / 2), 10),
    exhibitions: exhibitions >= 2 ? 25 : exhibitions === 1 ? 15 : 0,
    works: clamp(newWorks * 3, 15),
    offline: offline >= 2 ? 10 : offline === 1 ? 5 : 0,
    note: (input.statement || "").trim().length >= 200 ? 5 : 0,
  };
  const activity = Object.values(parts).reduce((sum, value) => sum + value, 0);
  const community = communityScore(uid, input.community, now);
  return {
    parts,
    activity,
    community,
    total: activity + community.total,
    marks: {
      work: exhibitions >= 1 || newWorks >= 5,
      steady: ledger.activeWeeks.length >= 8,
      meet: offline >= 1,
      community: community.total >= 10,
    },
    counts: { newWorks, newExhibitions: exhibitions, activeWeeks: ledger.activeWeeks.length, cheers, visitors, offline },
    ledger,
  };
}

export function markCount(marks: Partial<ActivityMarks> | null | undefined) {
  return marks ? activityMarkSlots.filter((slot) => marks[slot.id]).length : 0;
}

/** Editor picks shown big at the top of the artist page: the current month only. Older picks stay as a history line. */
export function splitEditorPicks(picks: string[] | null | undefined, now: Date) {
  const month = kstMonth(now);
  const valid = (picks ?? []).filter((value) => /^\d{4}-\d{2}$/.test(value)).sort().reverse();
  return { current: valid.includes(month) ? month : "", history: valid.filter((value) => value !== month) };
}
