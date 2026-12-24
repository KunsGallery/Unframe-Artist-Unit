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
  /** What kind of place it is and how it is furnished, for the filters. */
  kind: RoomKind; style: RoomStyle;
  /**
   * light: the room has a light map (`<id>-light.webp`), the wall's own light and shadows,
   * laid over the work so leaf shadows and falling light pass over it.
   * front: the room has a cut-out (`<id>-front.webp`) of what stands in front of the wall,
   * drawn over the work.
   */
  light?: boolean; front?: boolean;
};

export const roomKinds = [
  { id: "living", ko: "거실", en: "Living room" },
  { id: "bedroom", ko: "침실", en: "Bedroom" },
  { id: "study", ko: "서재·작업실", en: "Study" },
  { id: "dining", ko: "주방·다이닝", en: "Dining" },
  { id: "entry", ko: "현관·복도", en: "Hallway" },
  { id: "kids", ko: "아이방", en: "Kids' room" },
  { id: "office", ko: "사무실", en: "Office" },
  { id: "cafe", ko: "카페", en: "Café" },
  { id: "hotel", ko: "호텔", en: "Hotel" },
  { id: "shop", ko: "매장", en: "Shop" },
  { id: "lobby", ko: "로비", en: "Lobby" },
  { id: "gallery", ko: "전시장", en: "Gallery" },
  { id: "hall", ko: "대형 공간", en: "Large space" },
  { id: "hanok", ko: "한옥", en: "Hanok" },
  { id: "closeup", ko: "가까이 보기", en: "Close-up" },
  { id: "season", ko: "계절", en: "Seasonal" },
] as const;
export const roomStyles = [
  { id: "natural", ko: "내추럴", en: "Natural" },
  { id: "modern", ko: "모던", en: "Modern" },
  { id: "minimal", ko: "미니멀", en: "Minimal" },
  { id: "classic", ko: "클래식", en: "Classic" },
  { id: "vintage", ko: "빈티지", en: "Vintage" },
  { id: "industrial", ko: "인더스트리얼", en: "Industrial" },
  { id: "dark", ko: "다크", en: "Dark" },
  { id: "korean", ko: "한국 전통", en: "Korean" },
] as const;
export type RoomKind = typeof roomKinds[number]["id"];
export type RoomStyle = typeof roomStyles[number]["id"];

export const rooms: Room[] = [
  { id: "living", ko: "거실", en: "Living room", width: 456, height: 304, floor: 49, ceiling: 239, spots: [{ x: 0, top: 75, maxWidth: 380 }], paid: true, kind: "living", style: "natural" },
  { id: "bedroom", ko: "침실", en: "Bedroom", width: 456, height: 304, floor: 43, ceiling: 239, spots: [{ x: 0, top: 106, maxWidth: 400 }], paid: true, kind: "bedroom", style: "natural" },
  { id: "study", ko: "서재", en: "Study", width: 420, height: 280, floor: 36, ceiling: 232, spots: [{ x: 0, top: 110, maxWidth: 380 }], paid: true, kind: "study", style: "minimal" },
  { id: "office", ko: "사무실", en: "Office", width: 525, height: 350, floor: 51, ceiling: 282, spots: [{ x: 0, top: 92, maxWidth: 480 }], paid: true, kind: "office", style: "modern" },
  { id: "gallery", ko: "전시장", en: "Gallery", width: 795, height: 530, floor: 133, ceiling: 360, spots: [{ x: 0, top: 30, maxWidth: 720 }], paid: true, kind: "gallery", style: "minimal" },
  { id: "concrete", ko: "콘크리트 벽", en: "Concrete wall", width: 870, height: 580, floor: 148, ceiling: 402, spots: [{ x: 0, top: 30, maxWidth: 780 }], paid: true, kind: "gallery", style: "industrial" },
  { id: "apartment", ko: "아파트 거실", en: "Apartment living room", width: 417, height: 278, floor: 34, ceiling: 230, spots: [{ x: 15, top: 75, maxWidth: 330 }], kind: "living", style: "modern" },
  { id: "entry", ko: "현관 복도", en: "Hallway", width: 471, height: 314, floor: 41, ceiling: 240, spots: [{ x: -71, top: 114, maxWidth: 160 }, { x: 0, top: 114, maxWidth: 360 }], kind: "entry", style: "minimal" },
  { id: "hanok", ko: "한옥", en: "Hanok", width: 411, height: 274, floor: 34, ceiling: 207, spots: [{ x: 0, top: 60, maxWidth: 230 }], paid: true, kind: "hanok", style: "korean" },
  { id: "hall", ko: "대형 전시장", en: "Large hall", width: 1170, height: 780, floor: 178, ceiling: 503, spots: [{ x: 0, top: 30, maxWidth: 1050 }], paid: true, kind: "hall", style: "minimal" },
  { id: "darkwall", ko: "짙은 벽 거실", en: "Dark living room", width: 441, height: 294, floor: 30, ceiling: 250, spots: [{ x: 0, top: 99, maxWidth: 380 }], paid: true, kind: "living", style: "dark" },
  { id: "dining", ko: "다이닝룸", en: "Dining room", width: 468, height: 312, floor: 42, ceiling: 240, spots: [{ x: 0, top: 85, maxWidth: 360 }], paid: true, kind: "dining", style: "natural" },
  { id: "kitchen", ko: "주방", en: "Kitchen", width: 465, height: 310, floor: 40, ceiling: 240, spots: [{ x: -20, top: 85, maxWidth: 200 }, { x: 0, top: 125, maxWidth: 380 }], paid: true, kind: "dining", style: "modern" },
  { id: "kids", ko: "아이방", en: "Kids' room", width: 447, height: 298, floor: 43, ceiling: 240, spots: [{ x: 0, top: 108, maxWidth: 380 }], paid: true, kind: "kids", style: "natural" },
  { id: "studio", ko: "작업실", en: "Studio", width: 501, height: 334, floor: 41, ceiling: 275, spots: [{ x: 0, top: 103, maxWidth: 440 }], paid: true, kind: "study", style: "industrial" },
  { id: "cafe", ko: "카페", en: "Café", width: 540, height: 360, floor: 48, ceiling: 297, spots: [{ x: 0, top: 104, maxWidth: 440 }], paid: true, kind: "cafe", style: "vintage" },
  { id: "hotel", ko: "호텔 객실", en: "Hotel room", width: 504, height: 336, floor: 46, ceiling: 270, spots: [{ x: 0, top: 124, maxWidth: 400 }], paid: true, kind: "hotel", style: "classic" },
  { id: "shop", ko: "매장", en: "Shop", width: 609, height: 406, floor: 66, ceiling: 320, spots: [{ x: 0, top: 92, maxWidth: 360 }], paid: true, kind: "shop", style: "modern" },
  { id: "lobby", ko: "로비", en: "Lobby", width: 1050, height: 700, floor: 152, ceiling: 501, spots: [{ x: 0, top: 82, maxWidth: 950 }], paid: true, kind: "lobby", style: "modern" },
  { id: "warehouse", ko: "창고형 공간", en: "Warehouse", width: 1215, height: 810, floor: 185, ceiling: 550, spots: [{ x: 0, top: 30, maxWidth: 1100 }], paid: true, kind: "hall", style: "industrial" },
  { id: "closeup", ko: "스툴 옆 벽", en: "Wall by a stool", width: 249, height: 166, floor: 25, ceiling: 141, spots: [{ x: 0, top: 68, maxWidth: 200 }], paid: true, kind: "closeup", style: "minimal" },
  { id: "shelf", ko: "수납장 위", en: "Above a sideboard", width: 258, height: 172, floor: 22, ceiling: 149, spots: [{ x: 0, top: 82, maxWidth: 220 }], paid: true, kind: "closeup", style: "natural" },
  { id: "nightstand", ko: "협탁 옆", en: "By a nightstand", width: 255, height: 170, floor: 29, ceiling: 141, spots: [{ x: 45, top: 60, maxWidth: 110 }], paid: true, kind: "closeup", style: "natural" },
  { id: "season", ko: "겨울 거실", en: "Winter living room", width: 429, height: 286, floor: 33, ceiling: 240, spots: [{ x: -10, top: 88, maxWidth: 190 }, { x: 0, top: 162, maxWidth: 340 }], paid: true, kind: "season", style: "natural" },
  // Close walls, upright 4:5, measured from the furniture and the ceiling or the wall's base.
  { id: "v-concrete", ko: "노출 콘크리트 벽", en: "Bare concrete wall", width: 272, height: 340, floor: 57, ceiling: 268, spots: [{ x: 27, top: 30, maxWidth: 200 }], kind: "gallery", style: "industrial", light: true },
  { id: "v-linen", ko: "리넨 소파 위", en: "Above a linen sofa", width: 148, height: 185, floor: -33, ceiling: 218, spots: [{ x: -10, top: 85, maxWidth: 130 }], kind: "living", style: "natural", light: true, front: true },
  { id: "v-gallery", ko: "갤러리 흰 벽", en: "White gallery wall", width: 376, height: 470, floor: 91, ceiling: 330, spots: [{ x: 0, top: 30, maxWidth: 340 }], kind: "gallery", style: "minimal", light: true },
  { id: "v-terracotta", ko: "테라코타 벽", en: "Terracotta wall", width: 160, height: 200, floor: 30, ceiling: 169, spots: [{ x: 15, top: 35, maxWidth: 130 }], paid: true, kind: "living", style: "natural", light: true },
  { id: "v-slats", ko: "우드 루버 벽", en: "Wood slat wall", width: 240, height: 300, floor: 16, ceiling: 284, spots: [{ x: -10, top: 70, maxWidth: 200 }], paid: true, kind: "living", style: "dark", light: true },
  { id: "v-hanok", ko: "한지 벽", en: "Hanji wall", width: 248, height: 310, floor: 52, ceiling: 229, spots: [{ x: 0, top: 30, maxWidth: 220 }], paid: true, kind: "hanok", style: "korean", light: true },
  { id: "v-oak", ko: "오크 패널 벽", en: "Oak panel wall", width: 268, height: 335, floor: 61, ceiling: 260, spots: [{ x: 26, top: 40, maxWidth: 200 }], paid: true, kind: "entry", style: "minimal", light: true },
  { id: "v-sage", ko: "세이지 몰딩 벽", en: "Sage panelled wall", width: 264, height: 330, floor: 19, ceiling: 311, spots: [{ x: -20, top: 95, maxWidth: 150 }, { x: 0, top: 170, maxWidth: 230 }], paid: true, kind: "living", style: "classic", light: true },
  { id: "v-charcoal", ko: "핀 조명 차콜 벽", en: "Charcoal wall under a spotlight", width: 284, height: 355, floor: 47, ceiling: 270, spots: [{ x: 0, top: 30, maxWidth: 200 }], paid: true, kind: "gallery", style: "dark", light: true },
  { id: "v-blush", ko: "핑크 회벽 화장대", en: "Blush plaster above a dresser", width: 132, height: 165, floor: -55, ceiling: 220, spots: [{ x: 0, top: 85, maxWidth: 120 }], paid: true, kind: "bedroom", style: "modern", light: true },
  { id: "v-headboard", ko: "침대 머리맡", en: "Above the bed", width: 148, height: 185, floor: -66, ceiling: 251, spots: [{ x: -5, top: 115, maxWidth: 120 }], paid: true, kind: "bedroom", style: "minimal", light: true },
  { id: "v-zellige", ko: "타일 벽 카페", en: "Tiled café wall", width: 124, height: 155, floor: -68, ceiling: 223, spots: [{ x: -20, top: 108, maxWidth: 80 }, { x: 0, top: 130, maxWidth: 110 }], paid: true, kind: "cafe", style: "natural", light: true },
  { id: "v-studio", ko: "흰 벽돌 작업실", en: "White brick studio", width: 212, height: 265, floor: 23, ceiling: 242, spots: [{ x: -15, top: 30, maxWidth: 170 }], paid: true, kind: "study", style: "industrial", light: true },
  { id: "v-kids", ko: "하늘색 아이방", en: "Blue kids' room", width: 240, height: 300, floor: 38, ceiling: 250, spots: [{ x: -20, top: 60, maxWidth: 180 }], paid: true, kind: "kids", style: "natural", light: true },
  { id: "v-travertine", ko: "트래버틴 로비 벽", en: "Travertine lobby wall", width: 280, height: 350, floor: -35, ceiling: 385, spots: [{ x: 10, top: 80, maxWidth: 230 }], paid: true, kind: "lobby", style: "modern", light: true, front: true },
  { id: "v-window", ko: "창빛 드는 벽", en: "Wall in window light", width: 256, height: 320, floor: 43, ceiling: 260, spots: [{ x: 25, top: 40, maxWidth: 190 }], paid: true, kind: "living", style: "minimal", light: true },
  // Seasonal close walls (2026-12-24), members only.
  { id: "v-blossom", ko: "벚꽃 그림자 벽", en: "Wall with cherry blossom", width: 200, height: 250, floor: 9, ceiling: 241, spots: [{ x: 25, top: 40, maxWidth: 120 }], paid: true, kind: "season", style: "natural", light: true },
  { id: "v-tulip", ko: "튤립 놓인 세이지 벽", en: "Sage wall with tulips", width: 200, height: 250, floor: 4, ceiling: 246, spots: [{ x: -15, top: 60, maxWidth: 150 }], paid: true, kind: "season", style: "classic", light: true },
  { id: "v-palm", ko: "야자 그림자 흰 벽", en: "White wall with palm shadows", width: 188, height: 235, floor: 5, ceiling: 230, spots: [{ x: -10, top: 50, maxWidth: 140 }], paid: true, kind: "season", style: "natural", light: true },
  { id: "v-pool", ko: "물빛 일렁이는 벽", en: "Wall in pool light", width: 160, height: 200, floor: 12, ceiling: 188, spots: [{ x: 10, top: 45, maxWidth: 120 }], paid: true, kind: "season", style: "modern", light: true },
  { id: "v-maple", ko: "단풍 그림자 황토벽", en: "Ochre wall with maple shadows", width: 192, height: 240, floor: 5, ceiling: 235, spots: [{ x: -15, top: 55, maxWidth: 140 }], paid: true, kind: "season", style: "natural", light: true },
  { id: "v-persimmon", ko: "감 놓인 올리브 벽", en: "Olive wall with persimmons", width: 176, height: 220, floor: 17, ceiling: 203, spots: [{ x: 20, top: 40, maxWidth: 130 }], paid: true, kind: "season", style: "dark", light: true },
  { id: "v-christmas", ko: "크리스마스 트리 옆 벽", en: "Wall beside a Christmas tree", width: 212, height: 265, floor: 5, ceiling: 260, spots: [{ x: -25, top: 50, maxWidth: 140 }], paid: true, kind: "season", style: "minimal", light: true },
  { id: "v-candle", ko: "겨울 촛불 벽", en: "Winter wall with candles", width: 188, height: 235, floor: 3, ceiling: 232, spots: [{ x: 15, top: 80, maxWidth: 140 }], paid: true, kind: "season", style: "minimal", light: true },
];

/**
 * The rooms this artist can use: every room for paid members, the free ones for everyone.
 * Five are free (2026-12-24): the close gallery, linen sofa and concrete walls, the apartment
 * living room and the hallway. New rooms are added as member rooms.
 */
export const roomsFor = (paid: boolean) => rooms.filter((room) => paid || !room.paid);

export const roomImage = (room: Room) => `/assets/rooms/${room.id}.webp`;
export const roomLight = (room: Room) => `/assets/rooms/${room.id}-light.webp`;
export const roomFront = (room: Room) => `/assets/rooms/${room.id}-front.webp`;
/** Close walls are upright 4:5 photographs; whole rooms are 3:2. */
export const isTall = (room: Room) => room.height > room.width;
export const roomPicture = (room: Room) => isTall(room) ? { width: 1600, height: 2000 } : { width: 1800, height: 1200 };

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
    // Eye level, or a little above the middle of the free wall when a close picture ends lower.
    const wanted = typeof center === "number" && Number.isFinite(center) ? center : Math.min(eyeLevel, (min + max) / 2 + (max - min) * .15);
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
