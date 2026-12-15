// Turns an uploaded CV file into plain text for parseCvText, in the browser.
// .txt/.md are read as text; .docx is unzipped with the built-in
// DecompressionStream. PDFs, HWP and images need an AI reader (not set up), so
// the artist is asked to paste the text instead.

export class CvFileError extends Error {
  constructor(public reason: "unsupported" | "unreadable") { super(reason); }
}

export function docxXmlToText(xml: string) {
  return xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:(br|cr)\b[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

async function inflateRaw(data: Uint8Array) {
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Minimal ZIP reader: finds one file through the central directory.
export async function readZipEntry(buffer: ArrayBuffer, name: string) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65557); index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) { end = index; break; }
  }
  if (end < 0) throw new CvFileError("unreadable");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  for (let entry = 0; entry < count; entry += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const entryName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (entryName === name) {
      const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
      const data = bytes.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return decoder.decode(data);
      if (method === 8) return decoder.decode(await inflateRaw(data));
      throw new CvFileError("unreadable");
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new CvFileError("unreadable");
}

export async function readCvFile(file: File) {
  const name = file.name.toLowerCase();
  if (/\.(txt|md|csv)$/.test(name) || file.type.startsWith("text/")) return file.text();
  if (name.endsWith(".docx")) return docxXmlToText(await readZipEntry(await file.arrayBuffer(), "word/document.xml"));
  throw new CvFileError("unsupported");
}
