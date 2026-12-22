import type { ArtistSiteWork, RoomScene } from "../profile";

// Everything here is in centimetres on the wall. The pictures are rendered square to the
// wall by scripts/room-preview/render_rooms.py, so one centimetre is the same everywhere.
// Change a room there and its numbers here together.
type Spot = { x: number; top: number; maxWidth: number };
export type Room = {
  id: string; ko: string; en: string;
  /** Size of the wall the picture shows, and how much floor lies under it. */
  width: number; height: number; floor: number;
  /** Places to hang a work, first choice first: centre, top of the furniture below, widest work. */
  spots: Spot[];
};

export const rooms: Room[] = [
  { id: "living", ko: "거실", en: "Living room", width: 450, height: 300, floor: 42, spots: [{ x: -25, top: 95, maxWidth: 360 }] },
  { id: "bedroom", ko: "침실", en: "Bedroom", width: 450, height: 300, floor: 42, spots: [{ x: 0, top: 97, maxWidth: 400 }] },
  { id: "study", ko: "서재", en: "Study", width: 360, height: 240, floor: 30, spots: [{ x: -5, top: 118, maxWidth: 300 }] },
  { id: "office", ko: "사무실", en: "Office", width: 540, height: 360, floor: 55, spots: [{ x: -75, top: 97, maxWidth: 210 }, { x: -35, top: 132, maxWidth: 440 }] },
  { id: "gallery", ko: "전시장", en: "Gallery", width: 750, height: 500, floor: 75, spots: [{ x: -60, top: 15, maxWidth: 280 }, { x: 0, top: 33, maxWidth: 700 }] },
  { id: "concrete", ko: "콘크리트 벽", en: "Concrete wall", width: 750, height: 500, floor: 75, spots: [{ x: -30, top: 15, maxWidth: 500 }] },
];

export const roomImage = (room: Room) => `/assets/rooms/${room.id}.webp`;

export type WorkSize = { width: number; height: number };
const gap = 6;
const eyeLevel = 145;

/** The size on the wall, or null when it is unknown or the work does not hang flat. */
export function wallSize(work: Pick<ArtistSiteWork, "sizeHeight" | "sizeWidth" | "sizeDepth" | "sizeUnit" | "frame">): WorkSize | null {
  const unit = work.sizeUnit === "mm" ? .1 : 1;
  const height = Number(work.sizeHeight) * unit, width = Number(work.sizeWidth) * unit, depth = Number(work.sizeDepth || 0) * unit;
  if (work.frame === "none" || !(height >= 1) || !(width >= 1) || depth > 20) return null;
  return { width, height };
}

/**
 * Fits the photo to the stated size without stretching it. A photo lying the other way
 * means height and width were typed in the other order. A photo of some other shape
 * would show the work at a wrong size, so it is refused.
 */
export function matchPhoto(size: WorkSize, photoRatio: number): WorkSize | null {
  const off = (value: WorkSize) => Math.abs(Math.log(value.width / value.height / photoRatio));
  const turned = { width: size.height, height: size.width };
  const best = off(turned) < off(size) ? turned : size;
  if (!(off(best) <= Math.log(1.2))) return null;
  const width = Math.min(best.width, best.height * photoRatio);
  return { width, height: width / photoRatio };
}

export type Hanging = { room: Room; x: number; center: number; min: number; max: number };

/** Where the work hangs in this room, or null when it is too large for the wall. */
export function hang(room: Room, size: WorkSize, center?: number): Hanging | null {
  const ceiling = room.height - room.floor;
  for (const spot of room.spots) {
    const min = spot.top + gap + size.height / 2, max = ceiling - gap - size.height / 2;
    if (size.width > spot.maxWidth || max < min) continue;
    const wanted = typeof center === "number" && Number.isFinite(center) ? center : eyeLevel;
    return { room, x: spot.x, min, max, center: Math.min(max, Math.max(min, wanted)) };
  }
  return null;
}

/** The work's box in the picture, as fractions of its width and height. */
export function boxIn({ room, x, center }: Hanging, size: WorkSize) {
  return {
    left: .5 + (x - size.width / 2) / room.width,
    top: 1 - (room.floor + center + size.height / 2) / room.height,
    width: size.width / room.width,
    height: size.height / room.height,
  };
}

/** A scene saved on a work, checked again because it comes from the database. */
export function savedScene(value: unknown): RoomScene | null {
  const scene = value as RoomScene | null | undefined;
  return scene && typeof scene.center === "number" && rooms.some((room) => room.id === scene.room) ? { room: scene.room, center: scene.center } : null;
}
