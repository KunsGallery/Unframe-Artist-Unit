export const MAX_ROOM_IMAGE_BYTES = 3 * 1024 * 1024;
export const ROOM_IMAGE_MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
export type RoomImageExtension = keyof typeof ROOM_IMAGE_MIME;
const SAFE_ID = /^[A-Za-z0-9_-]{1,120}$/;
const ASSET = /^uau-viewing\/([a-f0-9]{64})\/([a-f0-9-]{36})\.(jpg|png|webp)$/;
export type RoomWork = {
  id: string; title: string; year: string; medium: string; dimensions: string;
  imageUrl?: string; privateAssetKey?: string; imageSource?: "public_portfolio";
};
export type RoomContents = { title: string; intro: string; artistName: string; works: RoomWork[] };
export type ViewingRoom = RoomContents & { id: string; ownerUid: string; artistSlug: string; active: boolean };

export function roomSafeId(value: unknown): value is string {
  return typeof value === "string" && SAFE_ID.test(value);
}
export function privateImageKey(value: unknown) {
  if (typeof value !== "string") return null;
  const parts = ASSET.exec(value);
  return parts ? { key: value, ownerHash: parts[1], extension: parts[3] as RoomImageExtension } : null;
}
function string(value: unknown, length: number) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function oldImageUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 4000) return "";
  // Keep existing links and site image paths but never interpret a private object key
  // as a public address. Invalid/data/credentialed schemes aren't rendered.
  if (/^\/(?!\/)[^\\\s]/.test(value)) return value;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
export function roomWorks(value: unknown): RoomWork[] {
  const used = new Set<string>();
  if (!Array.isArray(value)) return [];
  return value.slice(0, 9).flatMap(entry => {
    const row = record(entry);
    if (!roomSafeId(row.id) || used.has(row.id)) return [];
    const title = string(row.title, 120);
    // A marked private attachment never falls back to the public image, even if
    // its key becomes invalid or the private storage temporarily cannot serve it.
    const asset = privateImageKey(row.privateAssetKey);
    const imageUrl = !Object.hasOwn(row, "privateAssetKey") ? oldImageUrl(row.imageUrl) : "";
    if (!title || (!asset && !imageUrl)) return [];
    used.add(row.id);
    return [{
      id: row.id, title, year: string(row.year, 20), medium: string(row.medium, 120), dimensions: string(row.dimensions, 80),
      ...(asset ? { privateAssetKey: asset.key } : { imageUrl, ...(row.imageSource === "public_portfolio" ? { imageSource: "public_portfolio" as const } : {}) }),
    }];
  });
}
export function readViewingRoom(id: string, value: unknown): ViewingRoom | null {
  const data = record(value);
  if (!roomSafeId(id) || typeof data.ownerUid !== "string" || !data.ownerUid || typeof data.artistSlug !== "string") return null;
  return {
    id, ownerUid: data.ownerUid, artistSlug: data.artistSlug, active: data.active === true,
    title: string(data.title, 100), intro: string(data.intro, 1000), artistName: string(data.artistName, 160), works: roomWorks(data.works),
  };
}
/** Only an explicitly saved pre-share draft in this browser tab. No image bytes or legacy URLs. */
export function readRoomDraft(value: unknown) {
  const data = record(value);
  if (typeof data.title !== "string" || typeof data.intro !== "string" || !Array.isArray(data.works)) return null;
  const seen = new Set<string>();
  const works: RoomWork[] = data.works.slice(0, 9).flatMap(entry => {
    const row = record(entry);
    if (!roomSafeId(row.id) || seen.has(row.id)) return [];
    seen.add(row.id);
    const asset = privateImageKey(row.privateAssetKey);
    const image = !Object.hasOwn(row, "privateAssetKey") && row.imageSource === "public_portfolio" && oldImageUrl(row.imageUrl);
    return [{
      id: row.id, title: string(row.title, 120), year: string(row.year, 20), medium: string(row.medium, 120), dimensions: string(row.dimensions, 80),
      ...(asset ? { privateAssetKey: asset.key } : image ? { imageUrl: image, imageSource: "public_portfolio" as const } : {}),
    }];
  });
  return { title: data.title.slice(0,100), intro: data.intro.slice(0,1000), works };
}
export function roomContentForSave(input: RoomContents): RoomContents | null {
  const title = string(input.title, 100);
  const works = roomWorks(input.works);
  if (!title || !works.length) return null;
  // Never put any lifecycle field in an ordinary content edit.
  return { title, intro: string(input.intro, 1000), artistName: string(input.artistName, 160), works };
}
export function guestRoomAsset(input: ViewingRoom | null, workId: string) {
  if (input?.active !== true || !roomSafeId(workId)) return null;
  const asset = privateImageKey(input.works.find(work => work.id === workId)?.privateAssetKey);
  return asset ? { ...asset, ownerUid: input.ownerUid } : null;
}
export function publicPortfolioRoomImages(value: unknown, ownerUid: string) {
  const profile = record(value);
  if (profile.ownerUid !== ownerUid || profile.published !== true || profile.isDemonstration === true ||
      (Array.isArray(profile.siteSections) && !profile.siteSections.includes("works")) || !Array.isArray(profile.siteWorks)) return [];
  return profile.siteWorks.flatMap((work, i) => {
    const row = record(work);
    const imageUrl = oldImageUrl(row.displayImageUrl) || oldImageUrl(row.imageUrl);
    const title = string(row.title, 120);
    if (!imageUrl || !title) return [];
    return [{
      id: String(i), title, imageUrl, imageSource: "public_portfolio" as const,
      year: string(row.year, 20), medium: string(row.medium, 120), dimensions: string(row.dimensions, 80),
    }];
  });
}
export function roomImageApi(roomId: string, workId: string) {
  return "/api/viewing-room/image?" + new URLSearchParams({ room: roomId, work: workId });
}
