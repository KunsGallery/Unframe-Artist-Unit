// The artist profile wizard (/dashboard/start): six pages an artist fills in
// before asking for a U.A.U review. Private identity details live in
// `users/{uid}.artistIntake`; only the name the artist chose to show and the
// links they marked public are copied to the public page.
import type { ArtistSiteExhibition, ArtistSiteWork, UauUserProfile } from "../profile";

export type ArtistIntake = {
  legalNameKo?: string;
  legalNameEn?: string;
  /** Four digits, e.g. "1990". */
  birthYear?: string;
  phone?: string;
  useStageName?: boolean;
  stageNameKo?: string;
  stageNameEn?: string;
  /** Handle without the @. Required; admins always see it. */
  instagram?: string;
  instagramPublic?: boolean;
  /** Private copy of the website; users.websiteUrl holds it only when public. */
  website?: string;
  websitePublic?: boolean;
  portfolioUrl?: string;
  /**
   * How identity is checked at review time. "pending" waits for the phone
   * check, which is not connected yet; "overseas" means an admin checks by
   * email and Instagram instead.
   */
  verification?: "pending" | "verified" | "overseas";
  /** ISO time the artist asked for a review. */
  reviewRequestedAt?: string;
};

export type WorkFrame = "framed" | "unframed" | "none";
export type SizeUnit = "cm" | "mm";

export const intakeStepIds = ["basic", "works", "exhibition", "cv", "statement", "portfolio"] as const;
export type IntakeStepId = (typeof intakeStepIds)[number];

export const workTarget = 6;
export const bioMinimum = 10;
export const statementMinimum = 200;
export const cvTarget = 3;

const clean = (value?: string) => (value || "").trim();

export function normalizeInstagram(value?: string) {
  return clean(value).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
}

export function isInstagramHandle(value?: string) {
  return /^[A-Za-z0-9._]{2,30}$/.test(normalizeInstagram(value));
}

export function isWebUrl(value?: string) {
  return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(clean(value));
}

/** The names that appear on the public page and CV: the stage name when used. */
export function publicArtistNames(intake: ArtistIntake | undefined) {
  if (intake?.useStageName && (clean(intake.stageNameKo) || clean(intake.stageNameEn))) {
    return { ko: clean(intake.stageNameKo) || clean(intake.stageNameEn), en: clean(intake.stageNameEn) };
  }
  return { ko: clean(intake?.legalNameKo) || clean(intake?.legalNameEn), en: clean(intake?.legalNameEn) };
}

/** A number such as "53" or "45.5". */
export function isSizeNumber(value?: string) {
  return /^\d{1,5}(\.\d{1,2})?$/.test(clean(value));
}

/** "53 × 45.5 cm" (height × width × depth, then the unit). */
export function formatWorkSize(work: Pick<ArtistSiteWork, "sizeHeight" | "sizeWidth" | "sizeDepth" | "sizeUnit">) {
  const parts = [work.sizeHeight, work.sizeWidth, work.sizeDepth].map(clean).filter(Boolean);
  return parts.length ? `${parts.join(" × ")} ${work.sizeUnit || "cm"}` : "";
}

/**
 * Older works only have free text such as "116.8 × 91 cm", height first. Reads
 * it into the separate fields, and leaves anything unclear for the artist.
 */
export function withWorkSize(work: ArtistSiteWork): ArtistSiteWork {
  if (clean(work.sizeHeight) || clean(work.sizeWidth)) return work;
  const match = clean(work.dimensions).match(/^(\d{1,5}(?:\.\d{1,2})?)\s*[×xX*]\s*(\d{1,5}(?:\.\d{1,2})?)(?:\s*[×xX*]\s*(\d{1,5}(?:\.\d{1,2})?))?\s*(cm|mm)?$/i);
  if (!match) return work;
  return { ...work, sizeHeight: match[1], sizeWidth: match[2], sizeDepth: match[3] || "", sizeUnit: match[4]?.toLowerCase() === "mm" ? "mm" : "cm" };
}

/** The store page draws every scene to the real size, so it needs both numbers. */
export const hasWorkSize = (work: Partial<ArtistSiteWork>) => isSizeNumber(work.sizeHeight) && isSizeNumber(work.sizeWidth);

export const frameLabels: Record<WorkFrame, { ko: string; en: string }> = {
  framed: { ko: "액자 있음", en: "Framed" },
  unframed: { ko: "액자 없음", en: "Unframed" },
  none: { ko: "해당 없음 (입체·설치)", en: "Not applicable" },
};

/** What a saved work still lacks, for the work form's 저장 button. */
export function workProblems(work: Partial<ArtistSiteWork>) {
  const problems: string[] = [];
  if (!clean(work.title)) problems.push("title");
  if (!clean(work.imageUrl)) problems.push("image");
  if (!/^(19|20)\d{2}$/.test(clean(work.year))) problems.push("year");
  if (!clean(work.medium)) problems.push("medium");
  if (!isSizeNumber(work.sizeHeight)) problems.push("height");
  if (!isSizeNumber(work.sizeWidth)) problems.push("width");
  if (clean(work.sizeDepth) && !isSizeNumber(work.sizeDepth)) problems.push("depth");
  if (!work.frame) problems.push("frame");
  return problems;
}

/**
 * Values the artist used before, most used first, for the "반자동" fields:
 * materials, series and sizes. Sizes come back as whole sizes so one pick
 * fills height, width, depth and unit together.
 */
export function previousValues(works: ArtistSiteWork[], key: "medium" | "series", typed: string) {
  const counts = new Map<string, number>();
  for (const work of works) {
    const value = clean(work[key]);
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  const query = clean(typed).toLowerCase();
  return Array.from(counts.entries()).filter(([value]) => !query || value.toLowerCase().includes(query)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([value, count]) => ({ value, count }));
}

export function previousSizes(works: ArtistSiteWork[], typed: string) {
  const counts = new Map<string, { size: Pick<ArtistSiteWork, "sizeHeight" | "sizeWidth" | "sizeDepth" | "sizeUnit">; count: number }>();
  for (const work of works) {
    const label = formatWorkSize(work);
    if (!label || !isSizeNumber(work.sizeHeight)) continue;
    const current = counts.get(label);
    counts.set(label, { size: { sizeHeight: work.sizeHeight, sizeWidth: work.sizeWidth, sizeDepth: work.sizeDepth, sizeUnit: work.sizeUnit || "cm" }, count: (current?.count || 0) + 1 });
  }
  const query = clean(typed);
  return Array.from(counts.entries()).filter(([label]) => !query || label.startsWith(query)).sort((a, b) => b[1].count - a[1].count).slice(0, 6).map(([label, value]) => ({ label, ...value }));
}

/** Days from start to end, both counted ("2026-03-01" to "2026-03-03" is 3). */
export function exhibitionDays(start?: string, end?: string) {
  if (!start || !end) return 0;
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return 0;
  return Math.round((to - from) / 86400000) + 1;
}

const completeWorks = (works: ArtistSiteWork[] = []) => works.filter((work) => clean(work.title) && clean(work.imageUrl));
const exhibitionRecords = (records: ArtistSiteExhibition[] = []) => records.filter((record) => ["solo", "group", "art-fair"].includes(record.category || "") && clean(record.title));

export type IntakeStep = { id: IntakeStepId; done: boolean; have: number; need: number };

/** The six pages and whether each is filled enough to move on. */
export function intakeSteps(profile: Pick<UauUserProfile, "profileImageUrl" | "bio" | "siteWorks" | "siteExhibitions" | "artistStatement" | "artistIntake"> | null | undefined): IntakeStep[] {
  const intake = profile?.artistIntake;
  const basics = [
    Boolean(clean(profile?.profileImageUrl)),
    clean(profile?.bio).length >= bioMinimum,
    isInstagramHandle(intake?.instagram),
    Boolean(clean(intake?.legalNameKo) || clean(intake?.legalNameEn)),
    !intake?.useStageName || Boolean(clean(intake.stageNameKo) || clean(intake.stageNameEn)),
  ];
  const works = completeWorks(profile?.siteWorks).length;
  const exhibitions = exhibitionRecords(profile?.siteExhibitions).length;
  const cvLines = (profile?.siteExhibitions || []).filter((record) => clean(record.title) || clean(record.venue)).length;
  const statement = clean(profile?.artistStatement).length;
  const portfolio = isWebUrl(intake?.portfolioUrl) ? 1 : 0;
  return [
    { id: "basic", done: basics.every(Boolean), have: basics.filter(Boolean).length, need: basics.length },
    { id: "works", done: works >= workTarget, have: works, need: workTarget },
    { id: "exhibition", done: exhibitions >= 1, have: exhibitions, need: 1 },
    { id: "cv", done: cvLines >= cvTarget, have: cvLines, need: cvTarget },
    { id: "statement", done: statement >= statementMinimum, have: statement, need: statementMinimum },
    { id: "portfolio", done: portfolio === 1, have: portfolio, need: 1 },
  ];
}

/** The furthest page the artist may open: every page before it is done. */
export function reachableStep(steps: IntakeStep[]) {
  const firstOpen = steps.findIndex((step) => !step.done);
  return firstOpen === -1 ? steps.length - 1 : firstOpen;
}
