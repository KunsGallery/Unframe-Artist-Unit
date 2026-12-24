"use client";

import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { kstMonth } from "../community/activity-model";
import { db } from "../firebase-client";
import { challengeSlides, type HeroChallengeSlide } from "../hero-slides";
import { normalizeExhibition } from "../organizations";
import type { PublicProfile } from "../profile";
import { readChallenge, readDraw, readStudio, str, toDate, type Challenge, type Loose } from "../programs/programs-client";
import { featureIsFresh } from "../programs/programs-model";
import { fetchUnframeCalls } from "../unframe-calls/client";
import { callState, sortCalls } from "../unframe-calls/model";
import { homeNotices, liveShows, openChallenge, showNews, studioNews, weekSchedule, type HomeNews, type HomeNotice, type ScheduleDay, type StudioInput } from "./model";

export type HomeData = {
  ready: boolean;
  /** Some records could not be read; what did load is still shown. */
  partial: boolean;
  news: HomeNews[];
  schedule: ScheduleDay[];
  notices: HomeNotice[];
  challenge: Challenge | null;
  /** Works drawn in the latest theme challenge, which are promised a place on the main page. */
  drawn: HeroChallengeSlide[];
  studioCover: string;
};

const none = { tables: [], challenge: null, draws: { challenge: null, studio: null } };
const empty = (): HomeData => ({ ready: false, partial: false, news: [], schedule: [], notices: homeNotices({ ...none, now: new Date() }), challenge: null, drawn: [], studioCover: "" });

async function load(): Promise<HomeData> {
  const now = new Date();
  const store = db!;
  let partial = false;
  const list = async (name: string, field: string, value: boolean) => {
    try { return (await getDocs(query(collection(store, name), where(field, "==", value)))).docs.map((item) => ({ id: item.id, data: item.data() as Loose })).filter((item) => item.data.isDemonstration !== true); }
    catch { partial = true; return []; }
  };
  const one = async (name: string, id: string) => {
    try { const found = await getDoc(doc(store, name, id)); return found.exists() ? { id: found.id, data: found.data() as Loose } : null; }
    catch { partial = true; return null; }
  };
  const month = kstMonth(now);
  const [showRows, galleryRows, tableRows, studioRows, challengeRow, challengeFeature, studioFeature, callRows] = await Promise.all([
    list("exhibitions", "published", true), list("galleries", "published", true), list("guest_open_tables", "published", true), list("studio_posts", "hidden", false),
    one("challenges", month), one("program_feature", "challenge"), one("program_feature", "studio"),
    // The page doesn't wait long for another site, and stands without it.
    fetchUnframeCalls(4000).catch(() => []),
  ]);
  const shows = showRows.map((row) => normalizeExhibition(row.id, row.data));
  const galleries = galleryRows.map(({ id, data }) => ({ id, name: str(data.name), city: str(data.city) })).filter((item) => item.name);
  const tables = tableRows.map(({ id, data }) => ({ id, title: str(data.title), guest: str(data.guest), place: str(data.place), opensAt: toDate(data.opensAt), closesAt: toDate(data.closesAt), startsAt: toDate(data.startsAt), closed: data.closed === true }));
  const studio: StudioInput[] = studioRows.map((row) => readStudio(row.id, row.data));

  const slugs = Array.from(new Set(liveShows(shows, now).flatMap((show) => [...show.artistSlugs.slice(0, 3), ...(show.workRefs || []).slice(0, 3).map((ref) => ref.artistSlug)])));
  const artists = (await Promise.all(slugs.map(async (slug) => {
    // An artist who is no longer public is refused here; the exhibition still stands.
    try { const found = await getDoc(doc(store, "public_profiles", slug)); return found.exists() ? { ...found.data(), slug: found.id } as PublicProfile : null; } catch { return null; }
  }))).filter((artist): artist is PublicProfile => Boolean(artist?.published && !artist.isDemonstration));

  const fresh = (kind: "challenge" | "studio", row: { id: string; data: Loose } | null) => row && featureIsFresh(kind, toDate(row.data.confirmedAt), now) ? row : null;
  const challengeDraw = fresh("challenge", challengeFeature);
  const studioDraw = fresh("studio", studioFeature);
  const challenge = challengeRow ? readChallenge(challengeRow.id, challengeRow.data) : null;
  const news = [...showNews(shows, artists, galleries, now), ...studioNews(studio, now)];
  return {
    ready: true, partial, news,
    schedule: weekSchedule(shows, galleries, tables, now),
    notices: homeNotices({ tables, challenge, draws: { challenge: challengeDraw && readDraw(challengeDraw.id, challengeDraw.data), studio: studioDraw && readDraw(studioDraw.id, studioDraw.data) }, calls: sortCalls(callRows, now).filter((call) => callState(call, now) === "open"), now }),
    challenge: openChallenge(challenge, now),
    drawn: challengeSlides(challengeDraw?.data),
    studioCover: news.find((item) => item.kind === "os")?.images[0] || "",
  };
}

export function useHomeData(): HomeData {
  const [data, setData] = useState<HomeData>(empty);
  useEffect(() => {
    if (!db) { setData((current) => ({ ...current, ready: true, partial: true })); return; }
    let alive = true;
    load().then((next) => { if (alive) setData(next); }).catch(() => { if (alive) setData((current) => ({ ...current, ready: true, partial: true })); });
    return () => { alive = false; };
  }, []);
  return data;
}
