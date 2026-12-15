// Reads an existing CV pasted as text (or extracted from a file) into CV records.
// Rule-based, no external AI: it understands the common gallery layout
// ("개인전 | Solo Exhibitions", a year column, "Venue, “Title”, City, Country").
// Anything it cannot place is returned in `unparsed` for the artist to check.
import type { CvCategory, CvEntry } from "./cv-document";

const headings: [RegExp, CvCategory | null][] = [
  [/학력|education/i, "education"],
  [/개인전|solo/i, "solo"],
  [/단체전|group/i, "group"],
  [/아트\s*페어|art\s*fairs?/i, "art-fair"],
  [/수상|awards?|hono(u)?rs/i, "award"],
  [/레지던시|레지던스|residenc/i, "residency"],
  [/소장|collection|경매|auction|bibliograph|출판|publication|press|평론|연락|contact|작품|works|기타|other|활동|experience|프로젝트|project/i, null],
];

const yearStart = /^((?:19|20)\d{2})(?:\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?)?\s*[.,)]?\s+(.*)$/;
const quote = /[“"「『]([^”"」』]+)[”"」』]/;

// A heading is "국문 | English", a short Korean-only label, an all-caps label,
// or a plain English section name — not an ordinary record line.
const englishHeading = /^(selected\s+)?(solo|group|two[-\s]person|joint)?\s*(exhibitions?|shows?)$|^education$|^art\s*fairs?$|^(honou?rs\s*(and|&)\s*)?awards?$|^residenc(y|ies)$|^(public\s+)?collections?$|^auctions?$|^bibliography$|^publications?$/i;

function headingOf(line: string): { found: boolean; category: CvCategory | null } {
  if (line.length > 70 || /[,“"]/.test(line) || /^(19|20)\d{2}\b/.test(line)) return { found: false, category: null };
  const label = line.replace(/[:：]\s*$/, "").trim();
  const looksLikeHeading = label.includes("|") || /^[가-힣\s]{2,12}$/.test(label) || (/[A-Z]/.test(label) && label === label.toUpperCase()) || englishHeading.test(label);
  if (!looksLikeHeading) return { found: false, category: null };
  for (const [pattern, category] of headings) if (pattern.test(label)) return { found: true, category };
  return { found: false, category: null };
}

// Word/PDF copies often run two records together ("…Korea 2024 Gallery UP, …")
// or separate them with wide spaces. Split there, but never inside a quoted title.
export function splitCvLines(text: string) {
  const out: string[] = [];
  // Word soft breaks arrive as U+2028/U+2029 or vertical tabs.
  for (const raw of text.replace(/\r\n?|[\u2028\u2029\v\f]/g, "\n").replace(/\u00a0/g, " ").split("\n")) {
    for (const piece of raw.split(/\t+|\s{3,}/)) {
      let start = 0;
      let open = 0;
      for (let index = 0; index < piece.length; index += 1) {
        const char = piece[index];
        if (char === "“" || char === "「" || char === "『") open += 1;
        else if (char === "”" || char === "」" || char === "』") open = Math.max(0, open - 1);
        else if (char === "\"") open = open ? 0 : 1;
        if (open || char !== " " || index === 0) continue;
        const before = piece[index - 1];
        const rest = piece.slice(index + 1);
        if (/[A-Za-z가-힣)]/.test(before) && /^(?:19|20)\d{2}(?:[.\-/]\d{1,2})?\s+\S/.test(rest) && /[,|]/.test(piece.slice(start, index))) {
          out.push(piece.slice(start, index));
          start = index + 1;
        }
      }
      out.push(piece.slice(start));
    }
  }
  return out.map((line) => line.trim()).filter(Boolean);
}

const parts = (value: string) => value.split(",").map((part) => part.trim()).filter(Boolean);
const pad = (value?: string) => value ? value.padStart(2, "0") : undefined;

function place(list: string[]) {
  return { city: list[0] || "", country: list.slice(1).join(", ") };
}

function parseLine(category: CvCategory, line: string, carriedYear: string): Omit<CvEntry, "id"> | null {
  let year = carriedYear;
  let month: string | undefined;
  let day: string | undefined;
  let rest = line;
  const start = yearStart.exec(line);
  if (start) {
    year = start[1];
    month = pad(start[2]);
    day = pad(start[3]);
    rest = start[4];
  }
  rest = rest.replace(/\.\s*$/, "").trim();
  if (category === "award" && !start) {
    const end = /,?\s*((?:19|20)\d{2})\s*$/.exec(rest);
    if (end) { year = end[1]; rest = rest.slice(0, end.index).trim(); }
  }
  if (!year || !rest) return null;

  let invitational = false;
  if (/\(\s*(초대|invitational)\s*\)/i.test(rest)) {
    invitational = category === "solo";
    rest = rest.replace(/\s*\(\s*(초대|invitational)\s*\)/i, "").trim();
  }

  const titleMatch = quote.exec(rest);
  const title = titleMatch ? titleMatch[1].replace(/^[“"]+|[”"]+$/g, "").trim() : "";
  const before = titleMatch ? parts(rest.slice(0, titleMatch.index)) : [];
  const after = titleMatch ? parts(rest.slice(titleMatch.index + titleMatch[0].length)) : [];
  const all = parts(rest);
  const base = { category, year, ...(month ? { month } : {}), ...(day ? { day } : {}) };
  const flags = invitational ? { invitational: true } : {};

  if (category === "art-fair") {
    if (titleMatch) { const tail = withPlace(after, 1); return { ...base, title, venue: tail.head.join(", ") || before.join(", "), ...tail.place }; }
    const tail = withPlace(all.slice(1), 1);
    return { ...base, title: all[0] || "", venue: tail.head.join(", "), ...tail.place };
  }
  if (category === "education" || category === "award") {
    const tail = withPlace(all.slice(1), 1);
    return { ...base, title: all[0] || "", venue: tail.head.join(", "), ...tail.place };
  }
  if (titleMatch) {
    if (before.length) return { ...base, title, venue: before.join(", "), ...place(after), ...flags };
    const tail = withPlace(after, 1);
    return { ...base, title, venue: tail.head.join(", "), ...tail.place, ...flags };
  }
  const tail = withPlace(all, category === "residency" ? 1 : 2);
  if (category === "residency") return { ...base, title: "", venue: tail.head.join(", "), ...tail.place };
  return { ...base, venue: tail.head[0] || "", title: tail.head.slice(1).join(", "), ...tail.place, ...flags };
}

// The last two comma parts are the city and country; everything before them
// belongs to the venue (venues such as "EXCO Hall 1,2" contain commas).
function withPlace(list: string[], minHead: number) {
  if (list.length >= minHead + 2) return { head: list.slice(0, -2), place: place(list.slice(-2)) };
  return { head: list.slice(0, minHead), place: place(list.slice(minHead)) };
}

export type CvImportResult = { entries: CvEntry[]; unparsed: string[]; name?: { ko?: string; en?: string } };

export function parseCvText(text: string): CvImportResult {
  const entries: CvEntry[] = [];
  const unparsed: string[] = [];
  let name: CvImportResult["name"];
  let category: CvCategory | null = null;
  let inSection = false;
  let year = "";
  const stamp = Date.now().toString(36);
  for (const line of splitCvLines(text)) {
    const heading = headingOf(line);
    if (heading.found) { category = heading.category; inSection = true; year = ""; continue; }
    if (!inSection && !name && line.includes("|") && !/\d/.test(line)) {
      const [ko, en] = line.split("|").map((part) => part.trim());
      name = { ko: ko.replace(/\s+/g, ""), en };
      continue;
    }
    // A heading glued to its first record ("수상 | Awards Special Recognition, …")
    // is left for the artist rather than filed under the previous section.
    if (!category || /https?:\/\//.test(line) || / \| /.test(line)) { unparsed.push(line); continue; }
    const parsed = parseLine(category, line, year);
    if (!parsed) { unparsed.push(line); continue; }
    if (category !== "award") year = parsed.year;
    entries.push({ id: `import-${stamp}-${entries.length}`, ...parsed } as CvEntry);
  }
  return { entries, unparsed, ...(name ? { name } : {}) };
}
