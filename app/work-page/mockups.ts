// Places an artwork photo into the staged scenes, in the browser. Coordinates are
// pixels of an 896 × 1120 scene. pxPerCm was estimated from the furniture.
import { fitsHeldScene, isFlatWork, type ClosePoint, type PageFacts, type PageImages } from "./model";

const sceneWidth = 896, sceneHeight = 1120, scale = 2;
type Point = [number, number];
type Wall = { file: string; title?: string; pxPerCm: number; cx: number; bottomY: number; maxBottom?: number; filter: string; shadow: [number, number, number, string] };
const gallery: Wall = { file: "gallery", pxPerCm: 4, cx: 448, bottomY: 484, maxBottom: 760, filter: "none", shadow: [9, 12, 16, "rgba(0,0,0,.35)"] };
export const rooms: Wall[] = [
  { file: "shelf", title: "거실 · 햇빛 드는 벽", pxPerCm: 5.4, cx: 535, bottomY: 690, filter: "brightness(.96) sepia(.05)", shadow: [12, 12, 16, "rgba(60,45,25,.36)"] },
  { file: "lounge", title: "저녁의 라운지", pxPerCm: 5.1, cx: 640, bottomY: 540, filter: "brightness(.7) sepia(.25)", shadow: [14, 16, 22, "rgba(0,0,0,.6)"] },
  { file: "dining", title: "다이닝 · 식탁 위", pxPerCm: 4.2, cx: 455, bottomY: 440, filter: "brightness(.97) sepia(.03)", shadow: [-9, 11, 15, "rgba(60,40,30,.32)"] },
];
const leanQuad: Point[] = [[343, 135], [738, 120], [650, 963], [260, 845]];

/** Where a work hangs at true scale, or null when the wall is too small for it. */
export function wallBox(wall: Wall, facts: Pick<PageFacts, "height" | "width">) {
  const width = facts.width * wall.pxPerCm, height = facts.height * wall.pxPerCm, margin = 44;
  const bottom = Math.min(wall.maxBottom ?? wall.bottomY, Math.max(wall.bottomY, margin + height));
  const x = wall.cx - width / 2, y = bottom - height;
  return x < margin || x + width > sceneWidth - margin || y < margin - 1e-6 ? null : { x, y, width, height };
}

export const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error("image"));
  image.src = src;
});
export function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = Math.round(width); element.height = Math.round(height);
  const context = element.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas");
  context.imageSmoothingQuality = "high";
  return { element, context };
}

function homography([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Point[]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
function inverseMap(quad: Point[]) {
  const [a, b, c, d, e, f, g, h, i] = homography(quad);
  const m = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  return (x: number, y: number): Point => { const z = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z]; };
}
function sampler(art: HTMLImageElement) {
  // Halving first keeps a large photo from looking jagged once it is warped.
  const limit = Math.min(1, 2000 / Math.max(art.naturalWidth, art.naturalHeight));
  const { element, context } = canvas(art.naturalWidth * limit, art.naturalHeight * limit);
  context.drawImage(art, 0, 0, element.width, element.height);
  const { data, width, height } = context.getImageData(0, 0, element.width, element.height);
  return (u: number, v: number, channel: number) => {
    const fx = Math.min(1, Math.max(0, u)) * (width - 1), fy = Math.min(1, Math.max(0, v)) * (height - 1);
    const x = Math.floor(fx), y = Math.floor(fy), x1 = Math.min(width - 1, x + 1), y1 = Math.min(height - 1, y + 1), tx = fx - x, ty = fy - y;
    const at = (px: number, py: number) => data[(py * width + px) * 4 + channel];
    return (at(x, y) * (1 - tx) + at(x1, y) * tx) * (1 - ty) + (at(x, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
  };
}
const percentile = (values: number[], share: number, fallback: number) => values.sort((a, b) => a - b)[Math.floor(values.length * share)] || fallback;
const smooth = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const output = (element: HTMLCanvasElement) => element.toDataURL("image/jpeg", 0.9);
const sceneImage = (name: string) => loadImage(`/work-page/${name}.webp`);

async function hang(art: HTMLImageElement, facts: PageFacts, wall: Wall) {
  const box = wallBox(wall, facts);
  if (!box) return null;
  const { element, context } = canvas(sceneWidth * scale, sceneHeight * scale);
  context.drawImage(await sceneImage(wall.file), 0, 0, element.width, element.height);
  const [x, y, width, height] = [box.x, box.y, box.width, box.height].map((value) => value * scale);
  const [sx, sy, blur, color] = wall.shadow;
  context.save();
  context.shadowColor = color; context.shadowOffsetX = sx * scale; context.shadowOffsetY = sy * scale; context.shadowBlur = blur * scale;
  context.fillStyle = "#000"; context.fillRect(x, y, width, height);
  context.restore();
  context.fillStyle = "rgba(0,0,0,.28)"; context.fillRect(x + scale, y + scale, width, height);
  context.save(); context.filter = wall.filter; context.drawImage(art, x, y, width, height); context.restore();
  return output(element);
}

/** Artwork on the blank panel leaning on a cabinet. */
async function lean(sample: ReturnType<typeof sampler>) {
  const { element, context } = canvas(sceneWidth * scale, sceneHeight * scale);
  context.drawImage(await sceneImage("lean"), 0, 0, element.width, element.height);
  const quad = leanQuad.map(([x, y]) => [x * scale, y * scale] as Point), uv = inverseMap(quad);
  const left = Math.min(...quad.map((p) => p[0])), top = Math.min(...quad.map((p) => p[1]));
  const image = context.getImageData(left, top, Math.max(...quad.map((p) => p[0])) - left, Math.max(...quad.map((p) => p[1])) - top);
  const { data, width, height } = image, light: number[] = [];
  for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) { const [u, v] = uv(left + x, top + y); const k = (y * width + x) * 4; if (u > 0 && u < 1 && v > 0 && v < 1) light.push((data[k] + data[k + 1] + data[k + 2]) / 3); }
  const reference = percentile(light, 0.95, 255);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const [u, v] = uv(left + x + 0.5, top + y + 0.5);
    const opacity = Math.min(1, u / 0.004, (1 - u) / 0.004, v / 0.003, (1 - v) / 0.003);
    if (opacity <= 0) continue;
    const k = (y * width + x) * 4, shade = Math.min(1.05, (data[k] + data[k + 1] + data[k + 2]) / 3 / reference);
    for (let c = 0; c < 3; c += 1) data[k + c] = data[k + c] * (1 - opacity) + Math.min(255, sample(u, v, c) * shade) * opacity;
  }
  context.putImageData(image, left, top);
  return output(element);
}

/** Artwork over the green panel held in two hands; the green's brightness keeps the shadows. */
async function hands(sample: ReturnType<typeof sampler>) {
  const photo = await sceneImage("hands"), width = photo.naturalWidth, height = photo.naturalHeight;
  const { element, context } = canvas(width, height);
  context.drawImage(photo, 0, 0);
  const image = context.getImageData(0, 0, width, height), { data } = image, solid = 0.3, clear = 0.1;
  const greenness = (k: number) => (data[k + 1] - Math.max(data[k], data[k + 2])) / Math.max(data[k + 1], 40);
  let tl = [0, 0, 1e9], tr = [0, 0, -1e9], br = [0, 0, -1e9], bl = [0, 0, 1e9];
  const greens: number[] = [];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const k = (y * width + x) * 4;
    if (greenness(k) < solid) continue;
    if (x + y < tl[2]) tl = [x, y, x + y];
    if (x - y > tr[2]) tr = [x, y, x - y];
    if (x + y > br[2]) br = [x, y, x + y];
    if (x - y < bl[2]) bl = [x, y, x - y];
    if (x % 3 === 0 && y % 3 === 0) greens.push(data[k + 1]);
  }
  const quad = [tl, tr, br, bl].map((p) => [p[0], p[1]] as Point), uv = inverseMap(quad), reference = percentile(greens, 0.9, 200);
  // Light bounced off the green panel tints nearby skin and knit, so the clean-up reaches past the panel.
  const reach = Math.round(width * 0.09), within = (x: number, y: number) => x > Math.min(tl[0], bl[0]) - reach && x < Math.max(tr[0], br[0]) + reach && y > Math.min(tl[1], tr[1]) - reach && y < Math.max(bl[1], br[1]) + reach;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (!within(x, y)) continue;
    const k = (y * width + x) * 4, r = data[k], g = data[k + 1], b = data[k + 2], opacity = smooth(clear, solid, greenness(k));
    // Natural skin and cloth here never have more green than halfway between red and blue plus a little.
    const front = [r, g > Math.max(r, b) ? Math.max(r, b) : Math.min(g, r >= b ? (r + b) / 2 + 4 + (r - b) * 0.12 : g), b];
    const shade = Math.min(1.08, g / reference), [u, v] = opacity > 0 ? uv(x + 0.5, y + 0.5) : [0, 0];
    for (let c = 0; c < 3; c += 1) data[k + c] = front[c] * (1 - opacity) + (opacity > 0 ? Math.min(255, sample(u, v, c) * shade) * opacity : 0);
  }
  context.putImageData(image, 0, 0);
  return output(element);
}

export function cropPoint(art: HTMLImageElement, point: ClosePoint) {
  const side = point.size * Math.min(art.naturalWidth, art.naturalHeight);
  const x = Math.min(art.naturalWidth - side, Math.max(0, point.x * art.naturalWidth - side / 2)), y = Math.min(art.naturalHeight - side, Math.max(0, point.y * art.naturalHeight - side / 2));
  const { element, context } = canvas(800, 800);
  context.drawImage(art, x, y, side, side, 0, 0, 800, 800);
  return output(element);
}

export async function composeScenes(art: HTMLImageElement, facts: PageFacts): Promise<Omit<PageImages, "crops">> {
  const limit = Math.min(1, 1600 / Math.max(art.naturalWidth, art.naturalHeight)), small = canvas(art.naturalWidth * limit, art.naturalHeight * limit);
  small.context.fillStyle = "#fff"; small.context.fillRect(0, 0, small.element.width, small.element.height);
  small.context.drawImage(art, 0, 0, small.element.width, small.element.height);
  const images: Omit<PageImages, "crops"> = { art: output(small.element), rooms: [] };
  if (!isFlatWork(facts)) return images;
  images.gallery = await hang(art, facts, gallery) || undefined;
  for (const room of rooms) { const src = await hang(art, facts, room); if (src) images.rooms.push({ title: room.title!, src }); }
  if (fitsHeldScene(facts)) { const sample = sampler(art); images.lean = await lean(sample); images.hands = await hands(sample); }
  return images;
}
