// Home hero rotation. At most eight frames: this month's editor picks (one or two),
// the featured published work, and the U.A.U introduction, which is always there.
// A month with no pick simply has no pick frame.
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
export type HeroSlide = HeroPickSlide | HeroWorkSlide | HeroIntroSlide;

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

export function buildHeroSlides({ picks, month, work, random = Math.random }: { picks: PublicProfile[]; month: string; work?: HeroWorkInput | null; random?: () => number }): HeroSlide[] {
  const seen = new Set<string>();
  const pickSlides = picks.map((profile) => pickSlide(profile, month)).filter((slide): slide is HeroPickSlide => {
    if (!slide || seen.has(slide.slug)) return false;
    seen.add(slide.slug);
    return true;
  });
  const slides: HeroSlide[] = [...choosePicks(pickSlides, random)];
  // The featured work stays, unless it is a pick's own work shown twice.
  if (work && !seen.has(work.artistSlug)) slides.push({ kind: "work", key: `work:${work.href}`, href: work.href, title: work.title, artistName: work.artistName, year: work.year, image: work.image });
  slides.push({ kind: "intro", key: "intro" });
  return slides.slice(0, heroMaxSlides);
}

/** Pick IDs stored on editor_picks/{YYYY-MM}. */
export function pickSlugs(data: unknown): string[] {
  const slugs = (data as { slugs?: unknown } | null | undefined)?.slugs;
  return Array.isArray(slugs) ? Array.from(new Set(slugs.filter((slug): slug is string => typeof slug === "string" && slug.length > 0))) : [];
}
