// UNFRAME's own open calls. They are written and closed on join.unframe.kr; U.A.U
// only shows them. Dates travel as they are and the state is worked out when the
// page is looked at, so a call closes here at the same minute it closes there.

export const joinOrigin = "https://join.unframe.kr";
export const joinCallsUrl = `${joinOrigin}/opencall`;

export type UnframeCall = {
  id: string;
  title: string;
  subtitle: string;
  /** The first paragraph of the introduction. */
  summary: string;
  posterUrl: string;
  /** ISO times, empty when the team has not set one. */
  opensAt: string;
  closesAt: string;
  announcesAt: string;
  /** Closed by hand before the deadline. */
  closedEarly: boolean;
  createdAt: string;
};
export type CallState = "open" | "soon" | "closed";

const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, max) : "";
const isoTime = (value: unknown) => {
  if (typeof value !== "string" || !value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
};
const httpsUrl = (value: unknown) => {
  try { const url = new URL(String(value)); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; } catch { return ""; }
};

/** Null for drafts, hidden and archived calls: those never leave the server. */
export function readUnframeCall(record: Record<string, unknown> & { id: string }): UnframeCall | null {
  const title = text(record.title, 180);
  // join.unframe.kr reads a missing status as open.
  if (!record.id || !title || record.isVisible === false || ["draft", "archived"].includes(String(record.status ?? "open"))) return null;
  return {
    id: record.id, title,
    subtitle: text(record.subtitle, 200),
    summary: text(record.introText, 4000).split(/\n\s*\n/)[0].replace(/\s+/g, " ").slice(0, 220),
    posterUrl: httpsUrl(record.posterUrl),
    opensAt: isoTime(record.applicationStartAt), closesAt: isoTime(record.applicationEndAt), announcesAt: isoTime(record.announcementAt),
    closedEarly: record.status === "closed",
    createdAt: isoTime(record.createdAt),
  };
}

/** The same order of checks as join.unframe.kr. */
export function callState(call: UnframeCall, now: Date): CallState {
  if (call.closedEarly) return "closed";
  if (call.opensAt && Date.parse(call.opensAt) > now.getTime()) return "soon";
  if (call.closesAt && Date.parse(call.closesAt) < now.getTime()) return "closed";
  return "open";
}

const rank: Record<CallState, number> = { open: 0, soon: 1, closed: 2 };

/** Open calls first, the nearest deadline on top; then upcoming; then past, the latest on top. */
export function sortCalls(calls: UnframeCall[], now: Date): UnframeCall[] {
  return [...calls].sort((a, b) => {
    const first = callState(a, now), second = callState(b, now);
    if (first !== second) return rank[first] - rank[second];
    if (first === "closed") return (b.closesAt || b.createdAt).localeCompare(a.closesAt || a.createdAt);
    if (first === "soon") return a.opensAt.localeCompare(b.opensAt);
    return (a.closesAt || "9999").localeCompare(b.closesAt || "9999");
  });
}

/**
 * Where the button goes. join.unframe.kr/opencall shows one call at a time, so when
 * several are current each button opens that call's own application.
 */
export function callHref(call: UnframeCall, calls: UnframeCall[], now: Date) {
  const current = calls.filter((item) => callState(item, now) !== "closed");
  return callState(call, now) === "open" && current.length > 1 ? `${joinOrigin}/opencall/apply?openCallId=${encodeURIComponent(call.id)}` : joinCallsUrl;
}

/** "YYYY-MM-DD" in Korean time, or "". */
export function callDay(iso: string) {
  return iso ? new Date(Date.parse(iso) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) : "";
}

/** Whole days left on the Korean calendar; 0 on the last day. */
export function daysLeft(iso: string, now: Date) {
  return iso ? Math.round((Date.parse(callDay(iso)) - Date.parse(callDay(now.toISOString()))) / 86400000) : null;
}

export const savedTargetId = (callId: string) => `unframe:${callId}`;
