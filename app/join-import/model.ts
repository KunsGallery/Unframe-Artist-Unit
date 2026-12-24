// Bringing what an artist wrote on join.unframe.kr into their U.A.U profile.
// Nothing here overwrites: a value goes in only where the profile is still empty,
// and a work only when it isn't there yet.
import { isInstagramHandle, isWebUrl, normalizeInstagram, withWorkSize, type ArtistIntake } from "../artist/artist-intake";
import { payoutAmounts, payoutEntryId, type PayoutResult } from "../orb-payout/model";
import type { ArtistSiteWork, UauUserProfile } from "../profile";

export const importOrbs = payoutAmounts.join_import;
/** One fixed ledger id per artist, so the thank-you can only ever be written once. */
export const importEntryId = (uid: string) => payoutEntryId("join_import", uid);
/** used: another U.A.U account already took the thank-you for the same join details. */
export type ImportOrbs = PayoutResult | "used";
export const importGrantRef = "join-import";

export type JoinWork = { applicationId: string; index: number; title: string; material: string; year: string; size: string; previewUrl: string };
export type JoinFound = {
  legalNameKo: string; legalNameEn: string; birthYear: string; phone: string; stageName: string;
  instagram: string; website: string; statement: string; works: JoinWork[];
};
type Current = Pick<UauUserProfile, "artistIntake" | "artistStatement" | "siteWorks" | "websiteUrl"> | null | undefined;
export type FieldKey = "legalNameKo" | "legalNameEn" | "birthYear" | "phone" | "stageName" | "instagram" | "website" | "statement";
export type FieldChoice = { key: FieldKey; value: string; taken: boolean };
export type WorkChoice = { id: string; work: JoinWork; taken: boolean };

const record = (value: unknown) => (value && typeof value === "object" ? value as Record<string, unknown> : {});
const list = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const first = (...values: unknown[]) => values.map(text).find(Boolean) || "";
const hangul = /[가-힣]/;

// People type these links by hand: with or without https://, or only the handle.
const bareSite = /^(www\.\S+|[^\s@/]+\.(com|net|org|kr|io|me|co)(\/\S*)?)$/i;
function instagramOf(link: string) {
  const address = link.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (address) return /^(p|reel|reels|stories|explore)$/i.test(address[1]) ? "" : address[1];
  if (!link.startsWith("@") && (link.includes("/") || bareSite.test(link))) return "";
  return isInstagramHandle(link) ? normalizeInstagram(link) : "";
}
function websiteOf(link: string) {
  if (/instagram\.com/i.test(link)) return "";
  return isWebUrl(link) ? link : bareSite.test(link) ? `https://${link}` : "";
}

/** Reads join's answer. The newest application comes first, and wins over the older ones. */
export function readJoinFound(answer: unknown): JoinFound {
  const profile = record(record(answer).profile);
  const applications = list(record(answer).applications);
  const from = (key: string) => applications.map((item) => item[key]);
  const names = [profile.realName, ...from("name")].map(text).filter(Boolean);
  const links = [profile.snsLink, ...from("snsLink"), ...from("otherLink")].map(text).filter(Boolean);
  const birthYear = [profile.birthYear, ...from("birthYear")].map(text).find((year) => /^(19|20)\d{2}$/.test(year)) || "";
  return {
    legalNameKo: names.find((name) => hangul.test(name)) || "",
    legalNameEn: first(profile.englishName, ...from("englishName"), names.find((name) => !hangul.test(name))),
    birthYear,
    phone: first(profile.phone, ...from("phone")),
    stageName: first(profile.stageName, ...from("stageName")),
    instagram: first(...links.map(instagramOf)),
    website: first(...links.map(websiteOf)),
    statement: first(...from("artistStatement")),
    works: applications.flatMap((item) => list(item.works).filter((work) => text(work.title)).map((work) => ({
      applicationId: text(item.id), index: Number(work.index) || 0,
      title: text(work.title), material: text(work.material), year: text(work.year), size: text(work.size),
      previewUrl: /^https:\/\//.test(text(work.previewUrl)) ? text(work.previewUrl) : "",
    }))),
  };
}

const sameTitle = (value?: string) => (value || "").replace(/\s+/g, "").toLowerCase();
export const importedWorkId = (work: JoinWork) => `join-${work.applicationId}-${work.index}`;

const measures = (...values: unknown[]) => (values.join(" ").match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => a - b).join("x");

/** Many works are called "무제", so the size decides when both sides have one. */
function isSameWork(work: JoinWork, item: ArtistSiteWork) {
  if (item.id === importedWorkId(work)) return true;
  if (sameTitle(item.title) !== sameTitle(work.title) || (item.year && work.year && item.year !== work.year)) return false;
  const [here, there] = [measures(item.sizeHeight, item.sizeWidth, item.sizeDepth) || measures(item.dimensions), measures(work.size)];
  return !here || !there || here === there;
}

function currentValue(current: Current, key: FieldKey) {
  const intake = current?.artistIntake;
  if (key === "statement") return text(current?.artistStatement);
  if (key === "stageName") return text(intake?.stageNameKo) || text(intake?.stageNameEn);
  if (key === "website") return text(intake?.website) || text(current?.websiteUrl);
  return text(intake?.[key]);
}

/** What was found, each marked when the profile already has something there. */
export function fieldChoices(found: JoinFound, current: Current): FieldChoice[] {
  const keys: FieldKey[] = ["legalNameKo", "legalNameEn", "stageName", "birthYear", "phone", "instagram", "website", "statement"];
  return keys.filter((key) => found[key]).map((key) => ({ key, value: found[key], taken: Boolean(currentValue(current, key)) }));
}

export function workChoices(found: JoinFound, current: Current): WorkChoice[] {
  const works = current?.siteWorks || [];
  const seen = new Map<string, string>();
  return found.works.flatMap((work) => {
    // The same work sent with two applications is offered once; look-alikes within one application all stay.
    const label = `${sameTitle(work.title)}|${work.year}|${work.size}`;
    if (seen.has(label) && seen.get(label) !== work.applicationId) return [];
    seen.set(label, work.applicationId);
    const id = importedWorkId(work);
    return [{ id, work, taken: works.some((item) => isSameWork(work, item)) }];
  });
}

export function toSiteWork(work: JoinWork, images: Partial<ArtistSiteWork> = {}): ArtistSiteWork {
  return withWorkSize({ id: importedWorkId(work), title: work.title, year: /^\d{4}$/.test(work.year) ? work.year : "", medium: work.material, dimensions: work.size, ...images });
}

/** The change to save, worked out again from the profile as it is at that moment. */
export function importPatch(found: JoinFound, picked: FieldKey[], works: ArtistSiteWork[], current: Current) {
  const free = new Set(fieldChoices(found, current).filter((item) => !item.taken && picked.includes(item.key)).map((item) => item.key));
  const intake: ArtistIntake = {};
  for (const key of ["legalNameKo", "legalNameEn", "birthYear", "phone", "instagram", "website"] as const) if (free.has(key)) intake[key] = found[key];
  if (free.has("stageName")) {
    intake[hangul.test(found.stageName) ? "stageNameKo" : "stageNameEn"] = found.stageName;
    if (current?.artistIntake?.useStageName === undefined && ![found.legalNameKo, found.legalNameEn].includes(found.stageName)) intake.useStageName = true;
  }
  const existing = current?.siteWorks || [];
  const added = works.filter((work) => !existing.some((item) => item.id === work.id));
  return {
    intake,
    artistStatement: free.has("statement") ? found.statement : "",
    siteWorks: added.length ? [...existing, ...added] : null,
    count: free.size + added.length,
  };
}
