// Turns the sheets into JPEG files in the browser: each sheet is drawn as an SVG
// that carries its own styles, fonts and pictures. Chrome and Edge only; Safari
// skips pictures inside such an SVG.
import { canvas, loadImage } from "./mockups";
import { sheetCss } from "./sheet-css";

export const fontSources = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
  "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;600&family=EB+Garamond:wght@400;500&display=block",
];
export const canExport = () => /Chrome\//.test(navigator.userAgent);

const asData = (blob: Blob) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); });
async function read(url: string) { const response = await fetch(url); if (!response.ok) throw new Error("font"); return response; }

export function coversText(range: string, codes: number[]) {
  const spans = range.split(",").map((part) => { const [from, to] = part.trim().replace(/^U\+/i, "").split("-"); return from.includes("?") ? [parseInt(from.replace(/\?/g, "0"), 16), parseInt(from.replace(/\?/g, "F"), 16)] : [parseInt(from, 16), parseInt(to || from, 16)]; });
  return codes.some((code) => spans.some(([low, high]) => code >= low && code <= high));
}

/** Only the font files holding characters this page uses, written into the styles. */
async function embeddedFonts(text: string) {
  const codes = Array.from(new Set(Array.from(text, (letter) => letter.codePointAt(0) ?? 32)));
  const files = new Map<string, Promise<string>>();
  const sheets = await Promise.all(fontSources.map(async (source) => {
    const faces = (await (await read(source)).text()).match(/@font-face\s*{[^}]*}/g) || [];
    return Promise.all(faces.map(async (face) => {
      const range = face.match(/unicode-range:\s*([^;}]+)/i)?.[1], file = face.match(/url\(["']?([^"')]+\.woff2)["']?\)/)?.[1];
      if (!file || (range && !coversText(range, codes))) return "";
      const url = new URL(file, source).href;
      if (!files.has(url)) files.set(url, read(url).then(async (response) => asData(await response.blob())));
      return face.replace(/src:\s*[^;}]+/, `src:url(${await files.get(url)}) format("woff2")`);
    }));
  }));
  return sheets.flat().join("");
}

const svgFor = (markup: string, css: string, height: number) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1720" height="${height * 2}" viewBox="0 0 860 ${height}"><foreignObject width="860" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</style>${markup}</div></foreignObject></svg>`)}`;

/** `frame` is the visible preview; its measured heights become the image heights. */
export async function exportSheets(frame: HTMLIFrameElement, onStep?: (done: number, total: number) => void) {
  const page = frame.contentDocument;
  if (!page) throw new Error("preview");
  await page.fonts.ready;
  const elements = Array.from(page.querySelectorAll<HTMLElement>(".sheet"));
  const css = sheetCss + await embeddedFonts(`${page.body.textContent || ""}Q.`);
  const files: string[] = [];
  for (const element of elements) {
    const height = Math.floor(element.offsetHeight);
    const markup = new XMLSerializer().serializeToString(element);
    const image = await loadImage(svgFor(markup, css, height));
    await image.decode();
    const { element: target, context } = canvas(1720, height * 2);
    context.fillStyle = "#f6f4ee"; context.fillRect(0, 0, target.width, target.height);
    context.drawImage(image, 0, 0, target.width, target.height);
    let quality = 0.88, file = target.toDataURL("image/jpeg", quality);
    // Netlify accepts about 6 MB per request, with the file written as text.
    while (file.length > 4_000_000 && quality > 0.5) { quality -= 0.1; file = target.toDataURL("image/jpeg", quality); }
    files.push(file);
    onStep?.(files.length, elements.length);
  }
  return files;
}

// The editor's highlight lives only in the preview's own styles, never in the exported images.
const editorCss = "html{overflow-x:hidden}[data-part]{cursor:pointer}[data-part]:hover{box-shadow:inset 0 0 0 3px rgba(20,56,238,.3)}.is-focus,.is-focus:hover{box-shadow:inset 0 0 0 5px #1438ee}";
export const previewDocument = (sheets: string[], editing = false) => `<!doctype html><html lang="ko"><head><meta charset="utf-8">${fontSources.map((href) => `<link rel="stylesheet" href="${href}">`).join("")}<style>${sheetCss}${editing ? editorCss : ""}</style></head><body>${sheets.join("")}</body></html>`;
