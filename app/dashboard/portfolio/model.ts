export const presetNames = ["call", "gallery"] as const;
export type Preset = typeof presetNames[number];
export type Selection = { works: string[]; records: string[] };
export type Draft = Record<Preset, Selection>;
export const limits = { works: 12, records: 16 };
export const storageKey = (uid: string) => "uau:portfolio:v1:" + uid;
export function selectIds(input: unknown, available: readonly string[], max: number): string[] {
  const allowed = new Set(available);
  return Array.isArray(input) ? Array.from(new Set(input.filter((id): id is string => typeof id === "string" && allowed.has(id)))).slice(0, max) : [];
}
export function defaults(works: string[], records: string[]): Draft {
  return { call:{works:works.slice(0,8),records:records.slice(0,10)}, gallery:{works:works.slice(0,12),records:records.slice(0,16)} };
}
export function readDraft(raw: string | null, works: string[], records: string[]): Draft {
  const fallback = defaults(works, records);
  try {
    const value = JSON.parse(raw || "null");
    if (!value || typeof value !== "object") return fallback;
    for (const key of presetNames) {
      if (!value[key] || !Array.isArray(value[key].works) || !Array.isArray(value[key].records)) continue;
      fallback[key] = {works:selectIds(value[key].works,works,limits.works),records:selectIds(value[key].records,records,limits.records)};
    }
  } catch {}
  return fallback;
}
export function move(list: string[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const next = [...list]; [next[index],next[target]] = [next[target],next[index]]; return next;
}
export function imageSource(value?: string) {
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u0020]/.test(value)) return value;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; } catch { return ""; }
}

/** Browser print title and saved call history start with the same filename label. */
export function portfolioPdfFilename(artistName: string, presetLabel: string) {
  const name = artistName.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() || "Artist";
  return Array.from([name, presetLabel, "Portfolio"].join(" - ")).slice(0, 150).join("") + ".pdf";
}
