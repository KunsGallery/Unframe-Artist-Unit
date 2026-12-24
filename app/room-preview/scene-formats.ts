// Sizes a saved scene can take. Social sizes are for paid members.
export type SceneFormat = "original" | "4:5" | "1:1" | "9:16" | "16:9" | "5:4";
/** What the saved picture shows: the work in the room, or the work alone. */
export type SceneExport = "mockup" | "artwork";
/** Standard keeps social sizes at 1080 px wide; high is half again as large, about as sharp as the room pictures go. */
export type SceneQuality = "standard" | "high";
type Copy = { en: string; ko: string };
export const sceneFormats: (Copy & { id: SceneFormat; width: number; height: number })[] = [
  { id: "original", en: "Original", ko: "원본", width: 0, height: 0 },
  { id: "1:1", en: "Square 1:1", ko: "정사각 1:1", width: 1080, height: 1080 },
  { id: "4:5", en: "Feed 4:5", ko: "피드 4:5", width: 1080, height: 1350 },
  { id: "9:16", en: "Story 9:16", ko: "스토리 9:16", width: 1080, height: 1920 },
  { id: "16:9", en: "Wide 16:9", ko: "가로 16:9", width: 1920, height: 1080 },
  { id: "5:4", en: "Print 5:4", ko: "가로 5:4", width: 1350, height: 1080 },
];

/** The saved size in pixels, with the caption strip, for the size list. */
export function formatSize(format: SceneFormat, quality: SceneQuality, room: { width: number; height: number }) {
  const item = sceneFormats.find((value) => value.id === format)!;
  const scale = quality === "high" ? 1.5 : 1;
  if (item.width) return { width: item.width * scale, height: item.height * scale };
  const long = quality === "high" ? Math.max(room.width, room.height) : 1500;
  const ratio = room.width / room.height;
  return ratio >= 1 ? { width: Math.min(long, room.width), height: Math.round(Math.min(long, room.width) / ratio) } : { width: Math.round(Math.min(long, room.height) * ratio), height: Math.min(long, room.height) };
}

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * The part of the room picture to keep for a social size: the largest piece of that
 * shape, moved to keep the work in the middle but never past the edge of the picture.
 * Returns null when the work and a margin around it do not fit, so the caller shows
 * the whole room on paper instead of cutting the work.
 */
export function cropAround(picture: { width: number; height: number }, work: Rect, ratio: number, margin = .06): Rect | null {
  if (!(ratio > 0)) return null;
  const width = Math.min(picture.width, picture.height * ratio), height = width / ratio;
  const centreX = work.x + work.width / 2, centreY = work.y + work.height / 2;
  const x = Math.min(picture.width - width, Math.max(0, centreX - width / 2));
  const y = Math.min(picture.height - height, Math.max(0, centreY - height / 2));
  const padX = width * margin, padY = height * margin;
  const fits = work.x >= x + padX && work.x + work.width <= x + width - padX && work.y >= y + padY && work.y + work.height <= y + height - padY;
  return fits ? { x, y, width, height } : null;
}
