const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => name.startsWith("./") ? loadSource(`app/artist/${name.slice(2)}.ts`) : require(name);
  new Function("module", "exports", "require", compiled)(module, module.exports, localRequire);
  return module.exports;
}
const { parseCvText } = loadSource("app/artist/cv-import.ts");

// A made-up CV in the gallery's usual layout (no real artist's record).
const sample = `홍 길 동 | Gildong Hong

학력 | Education
2015 BFA in Painting, Hongik University, Seoul, Korea

개인전 | Solo Exhibitions
2026.03 Gallery One, “Quiet Rooms”, Seoul, Korea
Gallery Two, “Long Light” (초대), Busan, Korea
2024 Kün’s Gallery, “Paper Moon”, Seoul, Korea   2023 Gallery Three, “North”, Daegu, Korea

단체전 | Selected Group Exhibitions
2025 Gallery Four, “Together”, Seoul, Korea
      Gallery Five, “Blue Hour”, Seoul, Korea

아트페어 | Art Fairs
2025 “Art Fair One”, Convention Center(CC), Daejeon, Korea

수상내역 | Honors and Awards
Special Recognition, City Art Competition, Gwangju, Korea, 2020

레지던시 | Residencies
2019.06 Seaside Residency, Jeju, Korea

소장처 | Collections
Some Collection

Kün’s Gallery, Seoul, Korea. https://www.kunsgallery.com/`;

test("pasted CV text fills each section with year, place, title, city and country", () => {
  const { entries, unparsed } = parseCvText(sample);
  const by = (category) => entries.filter((item) => item.category === category);

  assert.deepEqual(by("education").map((item) => [item.year, item.title, item.venue, item.city, item.country]), [["2015", "BFA in Painting", "Hongik University", "Seoul", "Korea"]]);

  assert.deepEqual(by("solo").map((item) => [item.year, item.month || "", item.venue, item.title, item.city, item.country, Boolean(item.invitational)]), [
    ["2026", "03", "Gallery One", "Quiet Rooms", "Seoul", "Korea", false],
    ["2026", "", "Gallery Two", "Long Light", "Busan", "Korea", true],
    ["2024", "", "Kün’s Gallery", "Paper Moon", "Seoul", "Korea", false],
    ["2023", "", "Gallery Three", "North", "Daegu", "Korea", false],
  ]);

  assert.deepEqual(by("group").map((item) => [item.year, item.venue, item.title]), [["2025", "Gallery Four", "Together"], ["2025", "Gallery Five", "Blue Hour"]]);
  assert.deepEqual(by("art-fair").map((item) => [item.year, item.title, item.venue, item.city, item.country]), [["2025", "Art Fair One", "Convention Center(CC)", "Daejeon", "Korea"]]);
  assert.deepEqual(by("award").map((item) => [item.year, item.title, item.venue, item.city, item.country]), [["2020", "Special Recognition", "City Art Competition", "Gwangju", "Korea"]]);
  assert.deepEqual(by("residency").map((item) => [item.year, item.month, item.venue, item.city, item.country]), [["2019", "06", "Seaside Residency", "Jeju", "Korea"]]);

  assert.ok(unparsed.includes("Some Collection"));
  assert.ok(entries.every((item) => item.id));
});

test("a title written before the place is still read correctly", () => {
  const { entries } = parseCvText(`개인전 | Solo Exhibitions\n2024 “Mind Spectrum”, Gallery LP Seoul, Seoul, Korea`);
  assert.deepEqual(entries.map((item) => [item.title, item.venue, item.city, item.country]), [["Mind Spectrum", "Gallery LP Seoul", "Seoul", "Korea"]]);
});

test("lines before any known section are kept as unparsed, not guessed", () => {
  const { entries, unparsed } = parseCvText(`2024 Somewhere, “Something”, Seoul, Korea`);
  assert.equal(entries.length, 0);
  assert.deepEqual(unparsed, ["2024 Somewhere, “Something”, Seoul, Korea"]);
});

test("English-only headings work too", () => {
  const { entries } = parseCvText(`SOLO EXHIBITIONS\n2022 Space A, "Room", Tokyo, Japan\nRESIDENCIES\n2021 Studio B, Berlin, Germany`);
  assert.deepEqual(entries.map((item) => [item.category, item.title || "", item.venue, item.city]), [["solo", "Room", "Space A", "Tokyo"], ["residency", "", "Studio B", "Berlin"]]);
});

const files = loadSource("app/artist/cv-import-file.ts");

test("Word paragraph XML becomes one line per paragraph", () => {
  const xml = `<w:body><w:p><w:r><w:t>개인전 | Solo Exhibitions</w:t></w:r></w:p><w:p><w:r><w:t>2026</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Gallery &amp; Co, “Room”</w:t></w:r><w:r><w:br/><w:t>Gallery Two, &quot;B&quot;</w:t></w:r></w:p></w:body>`;
  assert.equal(files.docxXmlToText(xml), "개인전 | Solo Exhibitions\n2026\tGallery & Co, “Room”\nGallery Two, \"B\"\n");
});

test("a .docx built in memory is unzipped and read", async () => {
  const { deflateRawSync } = require("node:zlib");
  const name = Buffer.from("word/document.xml");
  const body = Buffer.from(`<w:p><w:r><w:t>학력 | Education</w:t></w:r></w:p>`);
  const data = deflateRawSync(body);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(body.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(body.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(0, 42);
  const centralOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(centralOffset, 16);
  const zip = Buffer.concat([local, name, data, central, name, end]);
  const xml = await files.readZipEntry(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length), "word/document.xml");
  assert.equal(files.docxXmlToText(xml), "학력 | Education\n");
});
