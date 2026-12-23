// Opening season: artists who sign up during the season enter with their public
// page. Score = votes 50 + follows 30 + visits 20, each scaled to the leader
// in that measure. 1st to 3rd go by score; UNFRAME picks the special and
// excellence awards. Keep window and limits in step with firestore.rules.

export type Weights = { votes: number; follows: number; visits: number };
export const defaultWeights: Weights = { votes: 50, follows: 30, visits: 20 };
export const maxPicks = 3;

export type Season = {
  id: string; title: string; intro: string;
  startsAt: Date | null; endsAt: Date | null;
  weights: Weights; published: boolean; resultsPublished: boolean;
  results: { top: string[]; special: string[]; excellence: string[] };
};

export type SeasonEntry = { seasonId: string; uid: string; slug: string; name: string };
export type Ballot = { voterUid: string; picks: string[] };
/** A follow or view of an artist page, as engagement_events keeps it. */
export type Engagement = { actorUid: string; action: string; targetType: string; targetId: string; active?: boolean; at: Date | null };

export type ScoreRow = SeasonEntry & { votes: number; follows: number; visits: number; score: number; parts: Weights };

export const emptySeason = (id: string): Season => ({ id, title: "", intro: "", startsAt: null, endsAt: null, weights: { ...defaultWeights }, published: false, resultsPublished: false, results: { top: [], special: [], excellence: [] } });

export const seasonIdOk = (id: string) => /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(id);

export function seasonProblems(season: Season) {
  const problems: string[] = [];
  if (!seasonIdOk(season.id)) problems.push("id");
  if (!season.title.trim()) problems.push("title");
  if (!season.startsAt || !season.endsAt || season.endsAt <= season.startsAt) problems.push("dates");
  const w = season.weights;
  if ([w.votes, w.follows, w.visits].some(value => !Number.isFinite(value) || value < 0)) problems.push("weights");
  return problems;
}

export function seasonOpen(season: Pick<Season, "published" | "startsAt" | "endsAt">, now = new Date()) {
  return Boolean(season.published && season.startsAt && season.endsAt && now >= season.startsAt && now <= season.endsAt);
}

const inWindow = (at: Date | null, season: Pick<Season, "startsAt" | "endsAt">) => Boolean(at && season.startsAt && season.endsAt && at >= season.startsAt && at <= season.endsAt);

/** Scores for every entry. Self-votes, self-follows and self-visits don't count; visits count one per visitor. */
export function computeScores(season: Season, entries: SeasonEntry[], ballots: Ballot[], engagements: Engagement[]): ScoreRow[] {
  const bySlug = new Map(entries.map(entry => [entry.slug, entry]));
  const votes = new Map<string, number>(), follows = new Map<string, Set<string>>(), visits = new Map<string, Set<string>>();
  for (const ballot of ballots) {
    for (const slug of Array.from(new Set(ballot.picks.slice(0, maxPicks)))) {
      const entry = bySlug.get(slug);
      if (entry && entry.uid !== ballot.voterUid) votes.set(slug, (votes.get(slug) || 0) + 1);
    }
  }
  for (const item of engagements) {
    const entry = bySlug.get(item.targetId);
    if (!entry || item.targetType !== "artist" || item.actorUid === entry.uid || !inWindow(item.at, season)) continue;
    const bucket = item.action === "follow" && item.active !== false ? follows : item.action === "view" ? visits : null;
    if (!bucket) continue;
    if (!bucket.has(item.targetId)) bucket.set(item.targetId, new Set());
    bucket.get(item.targetId)!.add(item.actorUid);
  }
  const rows = entries.map(entry => ({ ...entry, votes: votes.get(entry.slug) || 0, follows: follows.get(entry.slug)?.size || 0, visits: visits.get(entry.slug)?.size || 0 }));
  const top = { votes: Math.max(0, ...rows.map(row => row.votes)), follows: Math.max(0, ...rows.map(row => row.follows)), visits: Math.max(0, ...rows.map(row => row.visits)) };
  const part = (value: number, max: number, weight: number) => (max > 0 ? Math.round((value / max) * weight * 10) / 10 : 0);
  return rows.map(row => {
    const parts = { votes: part(row.votes, top.votes, season.weights.votes), follows: part(row.follows, top.follows, season.weights.follows), visits: part(row.visits, top.visits, season.weights.visits) };
    return { ...row, parts, score: Math.round((parts.votes + parts.follows + parts.visits) * 10) / 10 };
  }).sort((a, b) => b.score - a.score || b.votes - a.votes || a.name.localeCompare(b.name));
}

/** "2027-01-05T10:00" in Korea time, for datetime-local inputs. */
export function toKstInput(date: Date | null) {
  return date ? new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 16) : "";
}
export function fromKstInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+09:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
