// Sizes a saved scene can take. Social sizes are for paid members.
export type SceneFormat = "original" | "4:5" | "1:1" | "9:16";
type Copy = { en: string; ko: string };
export const sceneFormats: (Copy & { id: SceneFormat; width: number; height: number })[] = [
  { id: "original", en: "Room 3:2", ko: "원본 3:2", width: 0, height: 0 },
  { id: "4:5", en: "Feed 4:5", ko: "피드 4:5", width: 1080, height: 1350 },
  { id: "1:1", en: "Square 1:1", ko: "정사각 1:1", width: 1080, height: 1080 },
  { id: "9:16", en: "Story 9:16", ko: "스토리 9:16", width: 1080, height: 1920 },
];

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
