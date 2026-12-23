import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, where, type Firestore } from "firebase/firestore";
import { defaultWeights, type Ballot, type Engagement, type Season, type SeasonEntry } from "./model";

const asDate = (value: unknown) => (value && typeof (value as Timestamp).toDate === "function" ? (value as Timestamp).toDate() : null);
const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

function asSeason(id: string, data: Record<string, unknown>): Season {
  const w = (data.weights || {}) as Record<string, unknown>;
  const r = (data.results || {}) as Record<string, unknown>;
  return {
    id, title: String(data.title || ""), intro: String(data.intro || ""),
    startsAt: asDate(data.startsAt), endsAt: asDate(data.endsAt),
    weights: { votes: Number(w.votes ?? defaultWeights.votes), follows: Number(w.follows ?? defaultWeights.follows), visits: Number(w.visits ?? defaultWeights.visits) },
    published: data.published === true, resultsPublished: data.resultsPublished === true,
    results: { top: list(r.top), special: list(r.special), excellence: list(r.excellence) },
  };
}

export function seasonStore(db: Firestore) {
  return {
    async published() {
      const snapshot = await getDocs(query(collection(db, "seasons"), where("published", "==", true)));
      return snapshot.docs.map(item => asSeason(item.id, item.data())).sort((a, b) => (b.startsAt?.getTime() || 0) - (a.startsAt?.getTime() || 0));
    },
    async all() {
      const snapshot = await getDocs(collection(db, "seasons"));
      return snapshot.docs.map(item => asSeason(item.id, item.data())).sort((a, b) => (b.startsAt?.getTime() || 0) - (a.startsAt?.getTime() || 0));
    },
    async save(season: Season) {
      await setDoc(doc(db, "seasons", season.id), {
        title: season.title.trim(), intro: season.intro.trim(),
        startsAt: season.startsAt ? Timestamp.fromDate(season.startsAt) : null, endsAt: season.endsAt ? Timestamp.fromDate(season.endsAt) : null,
        weights: season.weights, published: season.published, resultsPublished: season.resultsPublished, results: season.results, updatedAt: serverTimestamp(),
      });
    },
    async entries(seasonId: string) {
      const snapshot = await getDocs(query(collection(db, "season_entries"), where("seasonId", "==", seasonId)));
      return snapshot.docs.map(item => item.data() as SeasonEntry);
    },
    async enter(seasonId: string, uid: string, slug: string, name: string) {
      await setDoc(doc(db, "season_entries", `${seasonId}__${uid}`), { seasonId, uid, slug, name: name.slice(0, 80), createdAt: serverTimestamp() });
    },
    async myBallot(seasonId: string, uid: string) {
      const snapshot = await getDoc(doc(db, "season_votes", `${seasonId}__${uid}`));
      return snapshot.exists() ? list(snapshot.data().picks) : [];
    },
    async vote(seasonId: string, uid: string, picks: string[]) {
      await setDoc(doc(db, "season_votes", `${seasonId}__${uid}`), { seasonId, voterUid: uid, picks, updatedAt: serverTimestamp() });
    },
    // Admin only: every ballot and the artist follows and views.
    async ballots(seasonId: string): Promise<Ballot[]> {
      const snapshot = await getDocs(query(collection(db, "season_votes"), where("seasonId", "==", seasonId)));
      return snapshot.docs.map(item => ({ voterUid: String(item.data().voterUid || ""), picks: list(item.data().picks) }));
    },
    async engagements(): Promise<Engagement[]> {
      const snapshot = await getDocs(query(collection(db, "engagement_events"), where("targetType", "==", "artist")));
      return snapshot.docs.map(item => {
        const data = item.data();
        return { actorUid: String(data.actorUid || ""), action: String(data.action || ""), targetType: String(data.targetType || ""), targetId: String(data.targetId || ""), active: data.active, at: asDate(data.createdAt) || asDate(data.updatedAt) };
      });
    },
  };
}
