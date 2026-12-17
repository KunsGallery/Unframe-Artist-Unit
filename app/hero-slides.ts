// Home hero rotation. At most eight frames: this month's editor picks (one or two),
// the theme challenge's drawn artists (up to three), the open studio's weekly
// picks (one or two), the featured published work, and the U.A.U introduction,
// which is always there. A month with no pick simply has no pick frame.
import type { PublicProfile } from "./profile";

export const heroMaxSlides = 8;
export const heroMaxPicks = 2;

type HeroImage = { src: string; thumbnailSrc?: string; displayWidth?: number; thumbnailWidth?: number; label: string };

export type HeroPickSlide = {
  kind: "pick";
  key: string;
  month: string;
  slug: string;
  artistName: string;
  workTitle?: string;
  place?: string;
  image: HeroImage;
};
export type HeroWorkSlide = { kind: "work"; key: string; href: string; title: string; artistName: string; year?: string; image: HeroImage };
export type HeroIntroSlide = { kind: "intro"; key: "intro" };
/** A theme challenge entry drawn for the cover. */
export type HeroChallengeSlide = { kind: "challenge"; key: string; month: string; theme: string; slug: string; artistName: string; title: string; image: HeroImage };
/** An open studio post drawn this week. */
export type HeroStudioSlide = { kind: "studio"; key: string; week: string; slug: string; artistName: string; title: string; video: boolean; image: HeroImage };
export type HeroSlide = HeroPickSlide | HeroChallengeSlide | HeroStudioSlide | HeroWorkSlide | HeroIntroSlide;

export type HeroWorkInput = { href: string; title: string; artistName: string; artistSlug: string; year?: string; image: HeroImage };

/** A pick frame needs a real picture: the artist's first published work, else the page cover. */
export function pickSlide(profile: PublicProfile, month: string): HeroPickSlide | null {
  if (!profile?.slug || profile.published !== true || profile.isDemonstration) return null;
  if (!(profile.editorPicks ?? []).includes(month)) return null;
  const artistName = (profile.artistName || profile.displayName || "").trim();
  if (!artistName) return null;
  const work = (profile.siteWorks ?? []).find((item) => item?.id && item.title && (item.displayImageUrl || item.imageUrl));
  const place = [profile.basedInCity, profile.country].map((value) => (value || "").trim()).filter(Boolean).join(", ") || undefined;
  if (work) {
    return {
      kind: "pick", key: `pick:${profile.slug}`, month, slug: profile.slug, artistName, workTitle: work.title, place,
      image: { src: (work.displayImageUrl || work.imageUrl)!, thumbnailSrc: work.thumbnailImageUrl, displayWidth: work.displayImageWidth, thumbnailWidth: work.thumbnailImageWidth, label: work.title },
    };
  }
  if (profile.siteCoverImageUrl) return { kind: "pick", key: `pick:${profile.slug}`, month, slug: profile.slug, artistName, place, image: { src: profile.siteCoverImageUrl, label: artistName } };
  return null;
}

/** Keeps the admin's order unless there are more picks than seats; then a fair random two. */
export function choosePicks<T>(items: T[], random: () => number = Math.random, max = heroMaxPicks) {
  if (items.length <= max) return items.slice();
  const pool = items.slice();
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, max);
}

export function buildHeroSlides({ picks, month, work, challenge = [], studio = [], random = Math.random }: { picks: PublicProfile[]; month: string; work?: HeroWorkInput | null; challenge?: HeroChallengeSlide[]; studio?: HeroStudioSlide[]; random?: () => number }): HeroSlide[] {
  const seen = new Set<string>();
  const pickSlides = picks.map((profile) => pickSlide(profile, month)).filter((slide): slide is HeroPickSlide => {
    if (!slide || seen.has(slide.slug)) return false;
    seen.add(slide.slug);
    return true;
  });
  const slides: HeroSlide[] = [...choosePicks(pickSlides, random), ...challenge.slice(0, 3), ...studio.slice(0, 2)].slice(0, heroMaxSlides - 1);
  // The featured work stays when there is room, unless its artist is already on the cover.
  const onCover = new Set(slides.map((slide) => ("slug" in slide ? slide.slug : "")));
  if (work && !onCover.has(work.artistSlug) && slides.length < heroMaxSlides - 1) slides.push({ kind: "work", key: `work:${work.href}`, href: work.href, title: work.title, artistName: work.artistName, year: work.year, image: work.image });
  slides.push({ kind: "intro", key: "intro" });
  return slides;
}

type FeatureWinner = { uid?: unknown; name?: unknown; slug?: unknown; title?: unknown; imageUrl?: unknown; thumbnailUrl?: unknown; video?: unknown; postId?: unknown };
type FeatureDraw = { period?: unknown; theme?: unknown; confirmedAt?: unknown; winners?: unknown };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const winnersOf = (draw: FeatureDraw | null | undefined) => (Array.isArray(draw?.winners) ? (draw!.winners as FeatureWinner[]) : []);

/** Cover frames for the latest confirmed challenge draw, read from program_feature/current. */
export function challengeSlides(draw: FeatureDraw | null | undefined): HeroChallengeSlide[] {
  const month = text(draw?.period);
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  return winnersOf(draw).flatMap((winner) => {
    const slug = text(winner.slug);
    const src = text(winner.imageUrl);
    const artistName = text(winner.name);
    if (!slug || !src.startsWith("https://") || !artistName) return [];
    const title = text(winner.title);
    return [{ kind: "challenge" as const, key: `challenge:${month}:${slug}`, month, theme: text(draw?.theme), slug, artistName, title, image: { src, thumbnailSrc: text(winner.thumbnailUrl) || undefined, label: title || artistName } }];
  }).slice(0, 3);
}

/** Frames for the latest open studio picks. */
export function studioSlides(draw: FeatureDraw | null | undefined): HeroStudioSlide[] {
  const week = text(draw?.period);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return [];
  return winnersOf(draw).flatMap((winner) => {
    const slug = text(winner.slug);
    const src = text(winner.imageUrl);
    const artistName = text(winner.name);
    if (!slug || !src.startsWith("https://") || !artistName) return [];
    const title = text(winner.title);
    return [{ kind: "studio" as const, key: `studio:${week}:${text(winner.postId) || slug}`, week, slug, artistName, title, video: winner.video === true, image: { src, label: title || artistName } }];
  }).slice(0, 2);
}

/** Pick IDs stored on editor_picks/{YYYY-MM}. */
export function pickSlugs(data: unknown): string[] {
  const slugs = (data as { slugs?: unknown } | null | undefined)?.slugs;
  return Array.isArray(slugs) ? Array.from(new Set(slugs.filter((slug): slug is string => typeof slug === "string" && slug.length > 0))) : [];
}
