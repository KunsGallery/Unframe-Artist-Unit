import { boxIn, roomFront, roomImage, roomLight, type Hanging, type WorkSize } from "./rooms";
import { cropAround, formatSize, sceneFormats, type SceneExport, type SceneFormat, type SceneQuality } from "./scene-formats";

async function picture(url: string) {
  // The page may already hold a copy fetched without cross-origin access.
  const response = await fetch(url, { mode: "cors", cache: "reload", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("image");
  return createImageBitmap(await response.blob());
}

function context2d(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  return context;
}

/** Draws the scene with a caption saying it is a mock-up, or the work alone. */
export async function sceneFile(hanging: Hanging, size: WorkSize, src: string, caption: string, note: string, format: SceneFormat = "original", quality: SceneQuality = "standard", what: SceneExport = "mockup") {
  const { room } = hanging;
  const [wall, work, light, front] = await Promise.all([
    picture(roomImage(room)), picture(src),
    room.light && what === "mockup" ? picture(roomLight(room)) : null,
    room.front && what === "mockup" ? picture(roomFront(room)) : null,
  ]);
  // The room with the work on it, at the picture's own size.
  const scene = document.createElement("canvas");
  scene.width = wall.width; scene.height = wall.height;
  const draw = context2d(scene);
  draw.drawImage(wall, 0, 0);
  const box = boxIn(hanging, size), cm = wall.width / room.width;
  const area = [box.left * wall.width, box.top * wall.height, box.width * wall.width, box.height * wall.height] as const;
  draw.fillStyle = "#777";
  for (const [color, x, y, blur] of [["rgba(25,22,18,.30)", 1.6, 2.2, 4], ["rgba(25,22,18,.28)", .3, .5, .9]] as const) {
    draw.shadowColor = color; draw.shadowOffsetX = x * cm; draw.shadowOffsetY = y * cm; draw.shadowBlur = blur * cm;
    draw.fillRect(...area);
  }
  draw.shadowColor = "transparent"; draw.imageSmoothingQuality = "high";
  draw.drawImage(work, ...area);
  if (light) {
    // The wall's light and shadows over the work, and nowhere else.
    draw.save(); draw.beginPath(); draw.rect(...area); draw.clip();
    draw.globalCompositeOperation = "multiply"; draw.drawImage(light, 0, 0, scene.width, scene.height);
    draw.restore(); light.close();
  }
  if (front) { draw.drawImage(front, 0, 0, scene.width, scene.height); front.close(); }
  const workSize = { width: work.width, height: work.height };
  wall.close();

  const target = sceneFormats.find((item) => item.id === format && item.width);
  const pixels = formatSize(format, quality, what === "artwork" ? workSize : scene);
  const canvas = document.createElement("canvas");
  const strip = Math.round(pixels.width * (target || pixels.width < pixels.height ? .075 : .05));
  canvas.width = pixels.width; canvas.height = pixels.height + (target ? 0 : strip);
  const out = context2d(canvas);
  out.fillStyle = "#fff"; out.fillRect(0, 0, canvas.width, canvas.height);
  out.imageSmoothingQuality = "high";
  const roomBox = { width: canvas.width, height: canvas.height - strip };
  if (what === "artwork") {
    // The work alone on paper, with a margin, never cut.
    out.fillStyle = "#F4F0E8"; out.fillRect(0, 0, roomBox.width, roomBox.height);
    const margin = target ? .1 : 0, room = { width: roomBox.width * (1 - margin * 2), height: roomBox.height * (1 - margin * 2) };
    const scale = Math.min(room.width / work.width, room.height / work.height);
    const width = work.width * scale, height = work.height * scale;
    out.drawImage(work, (roomBox.width - width) / 2, (roomBox.height - height) / 2, width, height);
  } else if (!target) out.drawImage(scene, 0, 0, roomBox.width, roomBox.height);
  else {
    const crop = cropAround(scene, { x: area[0], y: area[1], width: area[2], height: area[3] }, roomBox.width / roomBox.height);
    if (crop) out.drawImage(scene, crop.x, crop.y, crop.width, crop.height, 0, 0, roomBox.width, roomBox.height);
    else {
      // The work is too wide for this shape: the whole room on paper, nothing cut.
      out.fillStyle = "#F4F0E8"; out.fillRect(0, 0, roomBox.width, roomBox.height);
      const scale = Math.min(roomBox.width / scene.width, roomBox.height / scene.height);
      const width = scene.width * scale, height = scene.height * scale;
      out.drawImage(scene, (roomBox.width - width) / 2, (roomBox.height - height) / 2, width, height);
    }
  }
  work.close();
  const font = Math.round(canvas.width / (target || canvas.width < canvas.height ? 48 : 69));
  out.fillStyle = "#171817"; out.textBaseline = "middle";
  out.font = `${font}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
  const middle = canvas.height - strip / 2, edge = Math.round(canvas.width * .018) + 12;
  if (target || canvas.width < canvas.height) {
    // A narrow picture keeps the caption on one line and the note under the room.
    out.textAlign = "left"; out.fillText(caption, edge, middle - font * .62, canvas.width - edge * 2);
    out.fillStyle = "#6D6A62"; out.font = `${Math.round(font * .82)}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
    out.fillText(note, edge, middle + font * .68, canvas.width - edge * 2);
  } else {
    const noteWidth = out.measureText(note).width;
    out.textAlign = "right"; out.fillText(note, canvas.width - edge, middle);
    out.textAlign = "left"; out.fillText(caption, edge, middle, canvas.width - noteWidth - edge * 3);
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("canvas")), "image/jpeg", .92));
}
