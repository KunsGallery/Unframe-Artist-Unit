// What the main page shows, worked out from published records only.
// Pure functions: no Firebase imports, so the node tests can load it directly.
import { kstDay, kstMonth, kstWeek } from "../community/activity-model";

export type NewsKind = "ex" | "pj" | "os" | "nt";
export type NewsStatus = "now" | "soon" | "new" | "open";
export type HomeNews = { key: string; kind: NewsKind; status: NewsStatus; title: string; by: string; place: string; dates: string; intro: string; href: string; images: string[] };
export type ScheduleItem = { key: string; kind: "opening" | "table"; title: string; place: string; href: string };
export type ScheduleDay = { day: string; items: ScheduleItem[] };
export type HomeNotice = { key: string; date: string; status?: "recruiting" | "accepting" | "open"; kind: "recruit" | "opencall" | "table" | "challenge" | "challenge-draw" | "studio-draw"; subject: string; href: string };

export type ShowInput = { id: string; kind?: string; title: string; galleryId: string; startDate?: string; endDate?: string; description: string; artistSlugs: string[]; workRefs?: { artistSlug: string; workId: string }[] };
export type ArtistInput = { slug: string; artistName?: string; displayName?: string; siteWorks?: { id?: string; title?: string; imageUrl?: string; displayImageUrl?: string }[] };
export type GalleryInput = { id: string; name: string; city: string };
export type StudioInput = { id: string; title: string; note: string; authorName: string; coverUrl: string; photos: string[]; createdAt: Date | null };
export type TableInput = { id: string; title: string; guest: string; place: string; opensAt: Date | null; closesAt: Date | null; startsAt: Date | null; closed: boolean };
export type DrawInput = { period: string; theme?: string; confirmedAt: Date | null };

const day = 24 * 60 * 60 * 1000;
/** A process post counts as news for two weeks, like an open studio pick. */
export const studioFreshDays = 14;
export const studioNewsMax = 4;
/** Fewer works than this stand still in one row instead of flowing. */
export const flowMin = 6;
export const flowMax = 24;

export const validDay = (value: unknown): string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
export const shortDay = (value: string) => value.slice(5).replace("-", ".");

/** Current or upcoming, else null. An exhibition without an end date can't be called current; a project can. */
export function showStatus(show: ShowInput, today: string): "now" | "soon" | null {
  const start = validDay(show.startDate);
  const end = validDay(show.endDate);
  if (show.kind === "opencall" || !show.title.trim() || !start) return null;
  if (start > today) return "soon";
  if (end) return end >= today ? "now" : null;
  return show.kind === "project" && !show.endDate ? "now" : null;
}

/** Shows the page needs, so only their artists are read. */
export function liveShows<T extends ShowInput>(shows: T[], now: Date): T[] {
  const today = kstDay(now);
  const rank = (show: T) => showStatus(show, today) === "now" ? 0 : 1;
  return shows.filter((show) => showStatus(show, today)).sort((a, b) => rank(a) - rank(b)
    || (rank(a) === 0 ? validDay(b.startDate).localeCompare(validDay(a.startDate)) : validDay(a.startDate).localeCompare(validDay(b.startDate))));
}

export function showImages(show: ShowInput, artists: ArtistInput[], max = 3): string[] {
  const bySlug = new Map(artists.map((artist) => [artist.slug, artist]));
  const image = (work?: { imageUrl?: string; displayImageUrl?: string }) => work?.displayImageUrl || work?.imageUrl || "";
  const chosen = (show.workRefs || []).map((ref) => image(bySlug.get(ref.artistSlug)?.siteWorks?.find((work) => work.id === ref.workId)));
  // Without linked works, one work per participating artist stands in.
  const found = chosen.some(Boolean) ? chosen : show.artistSlugs.map((slug) => image(bySlug.get(slug)?.siteWorks?.find((work) => work.title && work.imageUrl)));
  return Array.from(new Set(found.filter(Boolean))).slice(0, max);
}

export function placeOf(show: { galleryId: string }, galleries: GalleryInput[]) {
  const gallery = galleries.find((item) => item.id === show.galleryId);
  return gallery ? [gallery.name, gallery.city].filter(Boolean).join(", ") : "";
}

export function studioNews(posts: StudioInput[], now: Date): HomeNews[] {
  return posts
    .filter((post) => post.title && post.coverUrl && post.createdAt && now.getTime() - post.createdAt.getTime() < studioFreshDays * day)
    .sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime())
    .slice(0, studioNewsMax)
    .map((post) => ({ key: `os:${post.id}`, kind: "os", status: "new", title: post.title, by: post.authorName, place: "", dates: shortDay(kstDay(post.createdAt!)), intro: post.note, href: "/open-studio", images: Array.from(new Set([post.coverUrl, ...post.photos])).slice(0, 3) }));
}

export function showNews(shows: ShowInput[], artists: ArtistInput[], galleries: GalleryInput[], now: Date): HomeNews[] {
  const today = kstDay(now);
  const nameOf = new Map(artists.map((artist) => [artist.slug, (artist.artistName || artist.displayName || "").trim()]));
  return liveShows(shows, now).map((show) => {
    const end = validDay(show.endDate);
    return {
      key: `show:${show.id}`, kind: show.kind === "project" ? "pj" : "ex", status: showStatus(show, today)!, title: show.title.trim(),
      by: show.artistSlugs.map((slug) => nameOf.get(slug)).filter(Boolean).slice(0, 3).join(", "),
      place: placeOf(show, galleries),
      dates: `${shortDay(validDay(show.startDate))} –${end ? ` ${shortDay(end)}` : ""}`,
      intro: show.description.trim(), href: `/exhibitions/${encodeURIComponent(show.id)}`, images: showImages(show, artists),
    };
  });
}

const tableOpen = (table: TableInput, now: Date) => !table.closed && Boolean(table.opensAt && table.closesAt) && table.opensAt! <= now && table.closesAt! > now;

/** From today to Sunday, Korean time. Days with nothing on are left out. */
export function weekSchedule(shows: ShowInput[], galleries: GalleryInput[], tables: TableInput[], now: Date): ScheduleDay[] {
  const today = kstDay(now);
  const last = kstDay(new Date(new Date(`${kstWeek(now)}T12:00:00+09:00`).getTime() + 6 * day));
  const days = new Map<string, ScheduleItem[]>();
  const add = (on: string, item: ScheduleItem) => { if (on >= today && on <= last) days.set(on, [...(days.get(on) || []), item]); };
  for (const show of shows) {
    if (show.kind === "opencall" || !show.title.trim() || !validDay(show.startDate)) continue;
    add(validDay(show.startDate), { key: `show:${show.id}`, kind: "opening", title: show.title.trim(), place: placeOf(show, galleries), href: `/exhibitions/${encodeURIComponent(show.id)}` });
  }
  for (const table of tables) {
    if (table.startsAt && table.title) add(kstDay(table.startsAt), { key: `table:${table.id}`, kind: "table", title: table.title, place: table.place, href: "/open-table" });
  }
  return Array.from(days, ([on, items]) => ({ day: on, items })).sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Notices anyone may read. The Atelier Board itself is for members, so these come
 * from the public records behind them: the open recruitment, UNFRAME's open calls,
 * sessions and draws.
 */
export function homeNotices(input: { tables: TableInput[]; challenge: { month: string; theme: string; status: string } | null; draws: { challenge: DrawInput | null; studio: DrawInput | null }; calls?: { id: string; title: string }[]; now: Date }): HomeNotice[] {
  const { tables, challenge, draws, calls = [], now } = input;
  const dated: HomeNotice[] = [];
  if (draws.challenge?.confirmedAt) dated.push({ key: "challenge-draw", kind: "challenge-draw", date: kstDay(draws.challenge.confirmedAt), subject: draws.challenge.theme || "", href: "/challenge" });
  if (draws.studio?.confirmedAt) dated.push({ key: "studio-draw", kind: "studio-draw", date: kstDay(draws.studio.confirmedAt), subject: draws.studio.period, href: "/open-studio" });
  dated.sort((a, b) => b.date.localeCompare(a.date));
  return [
    { key: "recruit", kind: "recruit", date: "", status: "recruiting", subject: "", href: "/recruit" },
    ...calls.map((call): HomeNotice => ({ key: `opencall:${call.id}`, kind: "opencall", date: "", status: "recruiting", subject: call.title, href: "/radar#opportunities" })),
    ...tables.filter((table) => tableOpen(table, now)).map((table): HomeNotice => ({ key: `table:${table.id}`, kind: "table", date: "", status: "accepting", subject: table.title, href: "/open-table" })),
    ...(openChallenge(challenge, now) ? [{ key: "challenge", kind: "challenge", date: "", status: "open", subject: challenge!.theme, href: "/challenge" } as HomeNotice] : []),
    ...dated,
  ];
}

export function openChallenge<T extends { month: string; theme: string; status: string }>(challenge: T | null, now: Date): T | null {
  return challenge && challenge.status === "open" && challenge.theme.trim() && challenge.month === kstMonth(now) ? challenge : null;
}

/** Newest first. The editor names a work "work-{time added}"; other ids keep their order at the end. */
export function newestWorks<T extends { id: string }>(works: T[], max = flowMax): T[] {
  const added = (work: T) => Number(/^work-(\d{13})/.exec(work.id)?.[1] || 0);
  return works.map((work, index) => ({ work, index })).sort((a, b) => added(b.work) - added(a.work) || a.index - b.index).slice(0, max).map(({ work }) => work);
}

/** Three lanes. Each repeats its works until one half is wider than the stage, so the loop has no gap. */
export function flowLanes<T>(works: T[], minPerHalf = 9): T[][] {
  return [0, 1, 2].map((lane) => works.filter((_, index) => index % 3 === lane)).filter((lane) => lane.length)
    .map((lane) => Array.from({ length: Math.ceil(minPerHalf / lane.length) }, () => lane).flat());
}
