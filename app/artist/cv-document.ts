// International-format artist CV, laid out like the Kün's Gallery A4 CV:
// a centred "국문 | English" name, bilingual section headings, a year column,
// and one line per record. Records are the artist's `siteExhibitions`.
import type { ArtistSiteExhibition } from "../profile";

export type CvCategory = "education" | "solo" | "group" | "art-fair" | "award" | "residency";
export type CvEntry = ArtistSiteExhibition;
export type CvLanguage = "en" | "ko";
export type CvFontId = "sans" | "serif" | "myeongjo" | "gothic" | "plex";
export type CvSettings = { nameKo?: string; nameEn?: string; birthYear?: string; font?: CvFontId; hideFooter?: boolean; language?: CvLanguage };

export const cvCategories: readonly CvCategory[] = ["education", "solo", "group", "art-fair", "award", "residency"];

export const cvHeadings: Record<CvCategory, { ko: string; en: string }> = {
  education: { ko: "학력", en: "Education" },
  solo: { ko: "개인전", en: "Solo Exhibitions" },
  group: { ko: "단체전", en: "Group Exhibitions" },
  "art-fair": { ko: "아트페어", en: "Art Fairs" },
  award: { ko: "수상", en: "Honors and Awards" },
  residency: { ko: "레지던시", en: "Residencies" },
};

export const groupSelectionLimit = 15;
export const cvFooterText = "U.A.U | Unframe Artist Unit | https://unframe.kr";

// The first font is the free default; the rest are for paid members.
export const cvFonts: readonly { id: CvFontId; ko: string; en: string; family: string; googleFamily: string; paid: boolean }[] = [
  { id: "sans", ko: "기본 고딕 (Noto Sans KR)", en: "Default sans (Noto Sans KR)", family: "'Noto Sans KR', 'Malgun Gothic', sans-serif", googleFamily: "Noto+Sans+KR:wght@400;500", paid: false },
  { id: "serif", ko: "명조 (Noto Serif KR)", en: "Serif (Noto Serif KR)", family: "'Noto Serif KR', serif", googleFamily: "Noto+Serif+KR:wght@400;500", paid: true },
  { id: "myeongjo", ko: "나눔명조", en: "Nanum Myeongjo", family: "'Nanum Myeongjo', serif", googleFamily: "Nanum+Myeongjo:wght@400;700", paid: true },
  { id: "gothic", ko: "나눔고딕", en: "Nanum Gothic", family: "'Nanum Gothic', sans-serif", googleFamily: "Nanum+Gothic:wght@400;700", paid: true },
  { id: "plex", ko: "IBM Plex Sans KR", en: "IBM Plex Sans KR", family: "'IBM Plex Sans KR', sans-serif", googleFamily: "IBM+Plex+Sans+KR:wght@400;500", paid: true },
];

export function cvCategoryOf(entry: CvEntry): CvCategory {
  return (cvCategories as readonly string[]).includes(entry.category || "") ? entry.category as CvCategory : "group";
}

const clean = (value?: string) => (value || "").trim();

export function daysInMonth(year: string, month: string) {
  return new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
}

export type CvField = "year" | "month" | "day" | "title" | "venue";

export function validateCvEntry(entry: CvEntry): { errors: CvField[]; warnings: CvField[] } {
  const errors: CvField[] = [];
  const warnings: CvField[] = [];
  const year = clean(entry.year);
  const month = clean(entry.month);
  const day = clean(entry.day);
  if (!/^(19|20)\d{2}$/.test(year)) errors.push("year");
  if (month && !/^(0[1-9]|1[0-2])$/.test(month)) errors.push("month");
  else if (!month && day) errors.push("month");
  else if (!month) warnings.push("month");
  if (day && month && !errors.includes("month") && !errors.includes("year") && (!/^\d{2}$/.test(day) || Number(day) < 1 || Number(day) > daysInMonth(year, month))) errors.push("day");
  if (cvCategoryOf(entry) === "residency") { if (!clean(entry.venue)) errors.push("venue"); }
  else if (!clean(entry.title)) errors.push("title");
  return { errors, warnings };
}

function placeParts(entry: CvEntry) {
  const city = clean(entry.city);
  const country = clean(entry.country);
  if (city || country) return [city, country].filter(Boolean);
  return clean(entry.location) ? [clean(entry.location)] : [];
}

const quoted = (value: string) => value ? `“${value}”` : "";

export function formatCvLine(entry: CvEntry, options: { language?: CvLanguage } = {}) {
  const category = cvCategoryOf(entry);
  const title = clean(entry.title);
  const venue = clean(entry.venue);
  const place = placeParts(entry);
  let parts: string[];
  if (category === "art-fair") parts = [quoted(title), venue, ...place];
  else if (category === "education") parts = [title, venue, ...place];
  else if (category === "award") parts = [title, venue, ...place, clean(entry.year)];
  else {
    const invitational = category === "solo" && entry.invitational && title ? ` ${options.language === "ko" ? "(초대)" : "(Invitational)"}` : "";
    parts = [venue, title ? `${quoted(title)}${invitational}` : "", ...place];
  }
  return parts.filter(Boolean).join(", ");
}

export function cvSortKey(entry: CvEntry) {
  return `${clean(entry.year) || "0000"}-${clean(entry.month) || "00"}-${clean(entry.day) || "00"}`;
}

function newestFirst(entries: CvEntry[]) {
  // Stable: records with the same date keep the order the artist gave them.
  return [...entries].sort((a, b) => cvSortKey(b).localeCompare(cvSortKey(a)));
}

export function needsGroupSelection(entries: CvEntry[]) {
  return entries.filter((entry) => cvCategoryOf(entry) === "group").length > groupSelectionLimit;
}

// Over 15 group shows, only the chosen ones print, headed "Selected". Until the
// artist chooses, the newest 15 stand in.
export function printedGroupEntries(entries: CvEntry[]) {
  const group = newestFirst(entries.filter((entry) => cvCategoryOf(entry) === "group"));
  if (group.length <= groupSelectionLimit) return { entries: group, selected: false };
  const chosen = group.filter((entry) => entry.selected);
  return { entries: (chosen.length ? chosen : group).slice(0, groupSelectionLimit), selected: true };
}

export type CvLine = { id: string; text: string; confirmed: boolean };
export type CvSection = { category: CvCategory; heading: { ko: string; en: string }; yearColumn: boolean; years: { year: string; lines: CvLine[] }[] };

export function buildCvDocument(entries: CvEntry[], options: { language?: CvLanguage } = {}): { sections: CvSection[] } {
  const sections: CvSection[] = [];
  for (const category of cvCategories) {
    let list: CvEntry[];
    let heading = cvHeadings[category];
    if (category === "group") {
      const printed = printedGroupEntries(entries);
      list = printed.entries;
      if (printed.selected) heading = { ko: heading.ko, en: `Selected ${heading.en}` };
    } else list = newestFirst(entries.filter((entry) => cvCategoryOf(entry) === category));
    if (!list.length) continue;
    const toLine = (entry: CvEntry): CvLine => ({ id: entry.id, text: formatCvLine(entry, options), confirmed: entry.galleryConfirmation === "confirmed" });
    const yearColumn = category !== "award";
    const years: CvSection["years"] = [];
    if (!yearColumn) years.push({ year: "", lines: list.map(toLine) });
    else for (const entry of list) {
      const year = clean(entry.year);
      const last = years[years.length - 1];
      if (last && last.year === year) last.lines.push(toLine(entry));
      else years.push({ year, lines: [toLine(entry)] });
    }
    sections.push({ category, heading, yearColumn, years });
  }
  return { sections };
}

export function resolveCvSettings(settings: CvSettings | undefined, paid: boolean) {
  const font = cvFonts.find((item) => item.id === settings?.font);
  return {
    font: (paid && font ? font.id : "sans") as CvFontId,
    hideFooter: paid && Boolean(settings?.hideFooter),
    language: (settings?.language === "ko" ? "ko" : "en") as CvLanguage,
  };
}

export function cvNameParts(settings: CvSettings) {
  const ko = clean(settings.nameKo).replace(/\s+/g, "");
  const hangul = /^[가-힣]+$/.test(ko);
  const birth = clean(settings.birthYear);
  return { ko: hangul ? Array.from(ko).join(" ") : clean(settings.nameKo), en: clean(settings.nameEn), birth: /^(19|20)\d{2}$/.test(birth) ? `b. ${birth}` : "" };
}

// eventDate is the older full-date field the artist page reads; keep it only
// when year, month and day are all known so no day is invented.
export function toStoredEntry(entry: CvEntry): CvEntry {
  const stored: CvEntry = { ...entry, year: clean(entry.year), month: clean(entry.month) || undefined, day: clean(entry.day) || undefined };
  delete stored.eventDate;
  if (stored.month && stored.day) stored.eventDate = `${stored.year}-${stored.month}-${stored.day}`;
  for (const key of Object.keys(stored) as (keyof CvEntry)[]) if (stored[key] === undefined || stored[key] === "") delete stored[key];
  stored.title = clean(entry.title);
  return stored;
}

export function fromStoredEntry(entry: CvEntry): CvEntry {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry.eventDate || "");
  return { ...entry, year: entry.year || match?.[1] || "", month: entry.month || match?.[2], day: entry.day || match?.[3] };
}
