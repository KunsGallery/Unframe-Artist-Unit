import { boxIn, roomImage, type Hanging, type WorkSize } from "./rooms";

async function picture(url: string) {
  // The page may already hold a copy fetched without cross-origin access.
  const response = await fetch(url, { mode: "cors", cache: "reload", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("image");
  return createImageBitmap(await response.blob());
}

/** Draws the scene at full size with a caption saying it is a mock-up. */
export async function sceneFile(hanging: Hanging, size: WorkSize, src: string, caption: string, note: string) {
  const [wall, work] = await Promise.all([picture(roomImage(hanging.room)), picture(src)]);
  const canvas = document.createElement("canvas"), strip = 90;
  canvas.width = wall.width; canvas.height = wall.height + strip;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(wall, 0, 0);
  const box = boxIn(hanging, size), cm = wall.width / hanging.room.width;
  const area = [box.left * wall.width, box.top * wall.height, box.width * wall.width, box.height * wall.height] as const;
  context.fillStyle = "#777";
  for (const [color, x, y, blur] of [["rgba(25,22,18,.30)", 1.6, 2.2, 4], ["rgba(25,22,18,.28)", .3, .5, .9]] as const) {
    context.shadowColor = color; context.shadowOffsetX = x * cm; context.shadowOffsetY = y * cm; context.shadowBlur = blur * cm;
    context.fillRect(...area);
  }
  context.shadowColor = "transparent"; context.imageSmoothingQuality = "high";
  context.drawImage(work, ...area);
  context.fillStyle = "#171817"; context.textBaseline = "middle";
  context.font = "26px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
  const middle = wall.height + strip / 2, noteWidth = context.measureText(note).width;
  context.textAlign = "right"; context.fillText(note, canvas.width - 32, middle);
  context.textAlign = "left"; context.fillText(caption, 32, middle, canvas.width - noteWidth - 110);
  wall.close(); work.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("canvas")), "image/jpeg", .92));
}
