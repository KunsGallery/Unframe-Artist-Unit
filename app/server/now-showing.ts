// Picks the one thing to mention in inquiry receipts: a current exhibition or
// project, or this month's challenge when there is none. Readers are
// injected so it can be tested without Firestore.
import type { NowShowing } from "./inquiry-email";

type Row = Record<string, unknown> & { id: string };
type Work = { id?: string; title?: string; imageUrl?: string; displayImageUrl?: string };
type Readers = {
  list(fields: string[]): Promise<Row[]>;
  readProfile(slug: string): Promise<Record<string, unknown> | null>;
  readChallenge(month: string): Promise<Record<string, unknown> | null>;
};

const day = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
const korea = (now: Date) => new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Open calls are left out: they address artists, not people asking about a work.
// A project may have no end date; an exhibition without one cannot be called current.
function isCurrent(row: Row, today: string) {
  const start = day(row.startDate);
  const end = day(row.endDate);
  if (row.kind === "opencall" || typeof row.title !== "string" || !row.title.trim() || !start || start > today) return false;
  return end ? end >= today : !row.endDate && row.kind === "project";
}

async function findImage(row: Row, readProfile: Readers["readProfile"]) {
  const ref = (Array.isArray(row.workRefs) ? row.workRefs[0] : undefined) as { artistSlug?: unknown; workId?: unknown } | undefined;
  const slug = ref?.artistSlug || (Array.isArray(row.artistSlugs) ? row.artistSlugs[0] : undefined);
  if (typeof slug !== "string" || !slug) return undefined;
  const profile = await readProfile(slug).catch(() => null);
  const works = (Array.isArray(profile?.siteWorks) ? profile.siteWorks as Work[] : []).filter((work) => work.title?.trim() && work.imageUrl?.trim());
  const work = works.find((item) => item.id === ref?.workId) || works[0];
  return work?.displayImageUrl || work?.imageUrl;
}

// Only while it takes entries, as /challenge shows it. No image: entries belong to
// many artists and none should be singled out.
async function findChallenge(today: string, readChallenge: Readers["readChallenge"]): Promise<NowShowing | null> {
  const month = today.slice(0, 7);
  const challenge = await readChallenge(month);
  const theme = typeof challenge?.theme === "string" ? challenge.theme.trim() : "";
  if (challenge?.status !== "open" || !theme) return null;
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { id: month, kind: "challenge", title: `이달의 챌린지: ${theme}`, startDate: `${month}-01`, endDate: `${month}-${lastDay}` };
}

/** The exhibition or project that opened most recently, else the open challenge, else null. */
export async function findNowShowing(readers: Readers, now = new Date()): Promise<NowShowing | null> {
  const today = korea(now);
  const rows = await readers.list(["kind", "title", "startDate", "endDate", "artistSlugs", "workRefs"]);
  const row = rows.filter((item) => isCurrent(item, today)).sort((a, b) => day(b.startDate).localeCompare(day(a.startDate)))[0];
  if (!row) return findChallenge(today, readers.readChallenge);
  return { id: row.id, kind: row.kind === "project" ? "project" : "exhibition", title: String(row.title).trim(), startDate: day(row.startDate), endDate: day(row.endDate), imageUrl: await findImage(row, readers.readProfile) };
}
