export const MAX_CALL_REQUIREMENTS = 30;
export const MAX_CALL_PDF_HISTORY = 12;

export type CallRequirement = { id: string; label: string; done: boolean };
export type CallPdfRecord = { id: string; filename: string; preset: string; recordedAt: number };
export type CallPreparation = { deadline: string; requirements: CallRequirement[]; pdfHistory: CallPdfRecord[] };
export type CallFields = { title: string; sourceUrl: string; deadline: string };
export type SavedCall = CallFields & {
  id: string;
  ownerUid: string;
  targetId: string;
  sourceKind: "manual" | "uau_opportunity";
  preparation: CallPreparation;
};

const dateOnly = /^(20\d{2}|21\d{2})-\d{2}-\d{2}$/;
const exactText = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
function record(value: unknown): Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function safeCallId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 240 &&
    value !== "." && value !== ".." && !/[\/\u0000-\u001f\u007f]/.test(value);
}

export function normalizeCallDeadline(value: unknown): string {
  if (typeof value !== "string" || !dateOnly.test(value)) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

export function safeCallSource(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 1000) return "";
  try {
    const url = new URL(value.trim());
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !url.hostname) return "";
    return url.href.length <= 1000 ? url.href : "";
  } catch {
    return "";
  }
}
export type CallPrepErrorCode = "unavailable" | "not_found" | "title" | "source" | "deadline" | "requirement" | "requirement_limit" | "filename";
export class CallPrepError extends Error {
  constructor(public readonly code: CallPrepErrorCode) {
    super(code);
    this.name = "CallPrepError";
  }
}

export function validateCallFields(input: CallFields): CallFields {
  const title = exactText(input.title, 180);
  if (!title) throw new CallPrepError("title");
  const sourceUrl = safeCallSource(input.sourceUrl);
  if (input.sourceUrl.trim() && !sourceUrl) throw new CallPrepError("source");
  const deadline = normalizeCallDeadline(input.deadline);
  if (input.deadline && !deadline) throw new CallPrepError("deadline");
  return { title, sourceUrl, deadline };
}

export function readCallPreparation(value: unknown): CallPreparation {
  const raw = record(value);
  const requirements: CallRequirement[] = [];
  const seenRequirements = new Set<string>();
  for (const value of Array.isArray(raw.requirements) ? raw.requirements : []) {
    const row = record(value), label = exactText(row.label, 160);
    if (!safeCallId(row.id) || !label || seenRequirements.has(row.id)) continue;
    seenRequirements.add(row.id);
    requirements.push({ id: row.id, label, done: row.done === true });
    if (requirements.length >= MAX_CALL_REQUIREMENTS) break;
  }
  const pdfHistory: CallPdfRecord[] = [];
  const seenPdfs = new Set<string>();
  for (const value of Array.isArray(raw.pdfHistory) ? raw.pdfHistory : []) {
    const row = record(value);
    const filename = exactText(row.filename, 180);
    if (!safeCallId(row.id) || !filename || typeof row.recordedAt !== "number" ||
        !Number.isFinite(row.recordedAt) || row.recordedAt <= 0 || row.recordedAt > 8.64e15 || seenPdfs.has(row.id)) continue;
    seenPdfs.add(row.id);
    pdfHistory.push({ id: row.id, filename, preset: exactText(row.preset, 80), recordedAt: row.recordedAt });
  }
  return { deadline: normalizeCallDeadline(raw.deadline), requirements, pdfHistory: pdfHistory.sort((a,b) => b.recordedAt - a.recordedAt).slice(0,MAX_CALL_PDF_HISTORY) };
}

export function readCallRecord(id: string, value: unknown, uid: string): SavedCall | null {
  const raw = record(value);
  if (!uid || raw.ownerUid !== uid || !safeCallId(id) ||
      (raw.recordType && raw.recordType !== "saved_call") ||
      (raw.targetType !== "opportunity" && raw.targetType !== "open_call") || raw.active === false) return null;
  const prep = readCallPreparation(raw.callPrep);
  if (!Object.hasOwn(record(raw.callPrep), "deadline")) prep.deadline = normalizeCallDeadline(raw.deadline) || normalizeCallDeadline(raw.importedDeadline);
  return {
    id, ownerUid: uid,
    targetId: safeCallId(raw.targetId) ? raw.targetId : "",
    title: exactText(raw.title, 180) || exactText(raw.targetTitle, 180) || exactText(raw.importedTitle, 180),
    sourceUrl: Object.hasOwn(raw, "sourceUrl") ? safeCallSource(raw.sourceUrl) :
      safeCallSource(raw.url) || safeCallSource(raw.applyUrl) || safeCallSource(raw.importedSourceUrl),
    deadline: prep.deadline,
    sourceKind: raw.sourceKind === "manual" ? "manual" : "uau_opportunity",
    preparation: prep,
  };
}

export function sortedCallRecords(calls: SavedCall[]) {
  return [...calls].sort((first,second) =>
    (first.deadline || "9999").localeCompare(second.deadline || "9999") ||
    first.title.localeCompare(second.title) || first.id.localeCompare(second.id)
  );
}

export function calendarDayKst(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function callDeadlineDays(deadline: string, now = new Date()): number | null {
  if (!normalizeCallDeadline(deadline)) return null;
  return Math.round((Date.parse(deadline + "T00:00:00Z") - Date.parse(calendarDayKst(now) + "T00:00:00Z")) / 86400000);
}

export function addCallRequirement(prep: CallPreparation, label: unknown, id: string): CallPreparation {
  const text = exactText(label, 160);
  if (!text || !safeCallId(id)) throw new CallPrepError("requirement");
  if (prep.requirements.some(item => item.id === id)) return prep;
  if (prep.requirements.length >= MAX_CALL_REQUIREMENTS) throw new CallPrepError("requirement_limit");
  return { ...prep, requirements: [...prep.requirements, { id, label: text, done: false }] };
}

export function setCallRequirement(prep: CallPreparation, id: string, done: boolean): CallPreparation {
  return { ...prep, requirements: prep.requirements.map(item => item.id === id ? { ...item, done } : item) };
}

export function removeCallRequirement(prep: CallPreparation, id: string): CallPreparation {
  return { ...prep, requirements: prep.requirements.filter(item => item.id !== id) };
}

export function newCallPdfRecord(id: string, filename: unknown, preset: unknown, recordedAt: number): CallPdfRecord {
  const name = exactText(filename, 180);
  if (!safeCallId(id) || !name || !Number.isFinite(recordedAt) || recordedAt <= 0 || recordedAt > 8.64e15) throw new CallPrepError("filename");
  // A label is all we keep. No local absolute paths, URLs, blobs or uploaded PDF bytes.
  return { id, filename: name.replace(/[\\/]/g, "-"), preset: exactText(preset,80), recordedAt };
}

export function appendCallPdfRecord(prep: CallPreparation, entry: CallPdfRecord): CallPreparation {
  return {
    ...prep,
    pdfHistory: [entry, ...prep.pdfHistory.filter(item => item.id !== entry.id)]
      .sort((a,b)=>b.recordedAt-a.recordedAt)
      .slice(0,MAX_CALL_PDF_HISTORY),
  };
}
