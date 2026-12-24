import { boxIn, roomImage, type Hanging, type WorkSize } from "./rooms";
import { cropAround, sceneFormats, type SceneFormat } from "./scene-formats";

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

/** Draws the scene at full size with a caption saying it is a mock-up. */
export async function sceneFile(hanging: Hanging, size: WorkSize, src: string, caption: string, note: string, format: SceneFormat = "original") {
  const [wall, work] = await Promise.all([picture(roomImage(hanging.room)), picture(src)]);
  // The room with the work on it, at the picture's own size.
  const scene = document.createElement("canvas");
  scene.width = wall.width; scene.height = wall.height;
  const draw = context2d(scene);
  draw.drawImage(wall, 0, 0);
  const box = boxIn(hanging, size), cm = wall.width / hanging.room.width;
  const area = [box.left * wall.width, box.top * wall.height, box.width * wall.width, box.height * wall.height] as const;
  draw.fillStyle = "#777";
  for (const [color, x, y, blur] of [["rgba(25,22,18,.30)", 1.6, 2.2, 4], ["rgba(25,22,18,.28)", .3, .5, .9]] as const) {
    draw.shadowColor = color; draw.shadowOffsetX = x * cm; draw.shadowOffsetY = y * cm; draw.shadowBlur = blur * cm;
    draw.fillRect(...area);
  }
  draw.shadowColor = "transparent"; draw.imageSmoothingQuality = "high";
  draw.drawImage(work, ...area);
  wall.close(); work.close();

  const target = sceneFormats.find((item) => item.id === format && item.width);
  const canvas = document.createElement("canvas");
  const strip = target ? Math.round(target.width * .075) : 90;
  canvas.width = target ? target.width : scene.width;
  canvas.height = target ? target.height : scene.height + strip;
  const out = context2d(canvas);
  out.fillStyle = "#fff"; out.fillRect(0, 0, canvas.width, canvas.height);
  out.imageSmoothingQuality = "high";
  if (!target) out.drawImage(scene, 0, 0);
  else {
    const room = { width: canvas.width, height: canvas.height - strip };
    const crop = cropAround(scene, { x: area[0], y: area[1], width: area[2], height: area[3] }, room.width / room.height);
    if (crop) out.drawImage(scene, crop.x, crop.y, crop.width, crop.height, 0, 0, room.width, room.height);
    else {
      // The work is too wide for this shape: the whole room on paper, nothing cut.
      out.fillStyle = "#F4F0E8"; out.fillRect(0, 0, room.width, room.height);
      const scale = Math.min(room.width / scene.width, room.height / scene.height);
      const width = scene.width * scale, height = scene.height * scale;
      out.drawImage(scene, (room.width - width) / 2, (room.height - height) / 2, width, height);
    }
  }
  const font = Math.round(canvas.width / (target ? 48 : 69));
  out.fillStyle = "#171817"; out.textBaseline = "middle";
  out.font = `${font}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
  const middle = canvas.height - strip / 2, edge = Math.round(canvas.width * .018) + 12;
  if (target) {
    // A narrow picture keeps the caption on one line and the note under the room.
    out.textAlign = "left"; out.fillText(caption, edge, middle - font * .62, canvas.width - edge * 2);
    out.fillStyle = "#6D6A62"; out.font = `${Math.round(font * .82)}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
    out.fillText(note, edge, middle + font * .68, canvas.width - edge * 2);
  } else {
    const noteWidth = out.measureText(note).width;
    out.textAlign = "right"; out.fillText(note, canvas.width - 32, middle);
    out.textAlign = "left"; out.fillText(caption, 32, middle, canvas.width - noteWidth - 110);
  }
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("canvas")), "image/jpeg", .92));
}
