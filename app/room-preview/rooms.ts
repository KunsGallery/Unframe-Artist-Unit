import type { ArtistSiteWork, RoomScene } from "../profile";

// Everything here is in centimetres on the wall. The pictures are AI photographs taken
// square to the wall (prompts in scripts/room-preview/README.md), measured once from the
// furniture and the ceiling, so one centimetre is the same everywhere on the wall.
// Change a picture and its numbers here together.
type Spot = { x: number; top: number; maxWidth: number };
export type Room = {
  id: string; ko: string; en: string;
  /** Size of the wall the picture shows, and how much floor lies under it. */
  width: number; height: number; floor: number;
  /** Height of the ceiling or beam above the floor, the highest a work may reach. */
  ceiling: number;
  /** Places to hang a work, first choice first: centre, top of the furniture below, widest work. */
  spots: Spot[];
  /** Only for paid members and members on a trial. */
  paid?: boolean;
};

export const rooms: Room[] = [
  { id: "living", ko: "거실", en: "Living room", width: 456, height: 304, floor: 49, ceiling: 239, spots: [{ x: 0, top: 75, maxWidth: 380 }] },
  { id: "bedroom", ko: "침실", en: "Bedroom", width: 456, height: 304, floor: 43, ceiling: 239, spots: [{ x: 0, top: 106, maxWidth: 400 }] },
  { id: "study", ko: "서재", en: "Study", width: 420, height: 280, floor: 36, ceiling: 232, spots: [{ x: 0, top: 110, maxWidth: 380 }] },
  { id: "office", ko: "사무실", en: "Office", width: 525, height: 350, floor: 51, ceiling: 282, spots: [{ x: 0, top: 92, maxWidth: 480 }] },
  { id: "gallery", ko: "전시장", en: "Gallery", width: 795, height: 530, floor: 133, ceiling: 360, spots: [{ x: 0, top: 30, maxWidth: 720 }] },
  { id: "concrete", ko: "콘크리트 벽", en: "Concrete wall", width: 870, height: 580, floor: 148, ceiling: 402, spots: [{ x: 0, top: 30, maxWidth: 780 }] },
  { id: "hanok", ko: "한옥", en: "Hanok", width: 411, height: 274, floor: 34, ceiling: 207, spots: [{ x: 0, top: 60, maxWidth: 230 }], paid: true },
  { id: "hall", ko: "대형 전시장", en: "Large hall", width: 1170, height: 780, floor: 178, ceiling: 503, spots: [{ x: 0, top: 30, maxWidth: 1050 }], paid: true },
];

/** The rooms this artist can use: every room for paid members, the others for everyone. */
export const roomsFor = (paid: boolean) => rooms.filter((room) => paid || !room.paid);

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
  const ceiling = Math.min(room.ceiling, room.height - room.floor);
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
