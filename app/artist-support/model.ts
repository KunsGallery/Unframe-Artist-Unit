export const supportCollections = {
  feedback: "artist_feedback_requests",
  tables: "guest_open_tables",
  applications: "guest_open_table_applications",
  // Staff-only notes keyed by the id of the request, application or session.
  staff: "artist_support_staff",
} as const;
export const supportRoles = ["super_admin", "editor", "curator"] as const;
// The same limits are enforced in firestore.rules.
export const supportLimits = { question: 500, works: 400, reply: 3000, story: 800, guest: 120, title: 120, place: 160, intro: 1200, decision: 700 };
export type Data = Record<string, unknown>;

export class SupportError extends Error {
  constructor(public readonly code: string) { super(code); }
}
/** Stands for the server's clock in a write; the rules accept nothing else. */
export const serverTime = Symbol("serverTime");
export type Flat = Record<string, string | boolean | number | Date | typeof serverTime>;
type Reader = { read(path: string): Promise<Data | null> };
export type SupportTx = Reader & { write(write: { path: string; values: Flat; merge?: boolean }): void };
export interface SupportStore extends Reader {
  list(collection: string, options: { limit: number; equal?: { field: string; value: string | boolean }; recent?: boolean }): Promise<{ id: string; data: Data }[]>;
  transaction<T>(work: (tx: SupportTx) => Promise<T>): Promise<T>;
}
export type ProfileAccess =
  | { state: "eligible"; start: string; end: string; term: string; slot: 1 | 2 }
  | { state: "free" | "dates" | "inactive" | "not_artist" };

export function kstDate(now: Date) {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}
export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = new Date(value + "T00:00:00Z");
  return !Number.isNaN(timestamp.getTime()) && timestamp.toISOString().slice(0, 10) === value;
}
export function addCalendarMonths(date: string, months: number) {
  const [year, month, day] = date.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}
function previousDay(date: string) {
  return new Date(Date.parse(date + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
}
export function feedbackAccess(profile: Data | null, paid: unknown, now: Date): ProfileAccess {
  if (profile?.accountType !== "artist") return { state: "not_artist" };
  if (!paid || typeof paid !== "object" || !["member", "founding"].includes(String((paid as Data).tier))) return { state: "free" };
  const { startedAt, expiresAt } = paid as Data;
  if (!validDay(startedAt) || !validDay(expiresAt) || expiresAt < startedAt) return { state: "dates" };
  const today = kstDate(now);
  const nextTerm = addCalendarMonths(startedAt, 12);
  if (today < startedAt || today > expiresAt || today >= nextTerm) return { state: "inactive" };
  const middle = addCalendarMonths(startedAt, 6);
  const slot = today < middle ? 1 : 2;
  const periodEnd = previousDay(slot === 1 ? middle : nextTerm);
  return { state: "eligible", start: slot === 1 ? startedAt : middle, end: expiresAt < periodEnd ? expiresAt : periodEnd, term: startedAt, slot };
}

export type FeedbackRecord = { id: string; mode: "written" | "in_person"; question: string; works: string; status: "received" | "answered"; reply: string; term: string; slot: number; createdAt: string; updatedAt: string; artistName?: string };
export type GuestTable = {
  id: string; title: string; guest: string; intro: string; place: string; opensAt: string; closesAt: string; startsAt: string;
  seats: number; published?: boolean; closed?: boolean; isOpen: boolean;
};
export type TableApplication = { id: string; eventId: string; story: string; question: string; status: "received" | "selected" | "not_selected"; reply: string; createdAt: string; updatedAt: string; artistName?: string };

export const val = (value: unknown) => typeof value === "string" ? value : "";
export function docSegment(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 240 &&
    !/[\/\u0000-\u001f\u007f]/.test(value) && value !== "." && value !== ".." && !/^__.*__$/.test(value);
}
export const eventId = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9]{7,40}$/.test(value);
export function kstTime(value: unknown) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || !validDay(value.slice(0, 10))) return null;
  const date = new Date(value + ":00+09:00");
  return !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}
export function toKstInput(iso: string) {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : new Date(time + 9 * 3600000).toISOString().slice(0, 16);
}
export function readGuestTable(id: string, data: Data, now: Date, operator = false): GuestTable {
  const { title, guest, intro, place, opensAt, closesAt, startsAt } = data;
  const published = data.published === true, closed = data.closed === true;
  const time = now.getTime();
  return {
    id, title: val(title), guest: val(guest), intro: val(intro), place: val(place), seats: Number(data.seats) || 0,
    opensAt: val(opensAt), closesAt: val(closesAt), startsAt: val(startsAt),
    isOpen: published && !closed && Date.parse(val(opensAt)) <= time && time < Date.parse(val(closesAt)),
    ...(operator ? { published, closed } : {}),
  };
}
export function readFeedback(id: string, data: Data, operator = false): FeedbackRecord {
  return { id, mode: data.mode === "in_person" ? "in_person" : "written", question: val(data.question), works: val(data.works),
    status: data.status === "answered" ? "answered" : "received", reply: val(data.reply), term: val(data.term), slot: Number(data.slot) || 1,
    createdAt: val(data.createdAt), updatedAt: val(data.updatedAt), ...(operator ? { artistName: val(data.artistName) } : {}),
  };
}
export function readApplication(id: string, data: Data, operator = false): TableApplication {
  return { id, eventId: val(data.eventId), story: val(data.story), question: val(data.question),
    status: data.status === "selected" ? "selected" : data.status === "not_selected" ? "not_selected" : "received",
    reply: val(data.reply), createdAt: val(data.createdAt), updatedAt: val(data.updatedAt), ...(operator ? { artistName: val(data.artistName) } : {}),
  };
}
