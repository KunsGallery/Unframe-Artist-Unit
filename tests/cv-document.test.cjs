const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, require);
  return module.exports;
}
const cv = loadSource("app/artist/cv-document.ts");

const entry = (values) => ({ id: values.id || Math.random().toString(36).slice(2), title: "", year: "2026", ...values });

test("dates: year is required, month is recommended, day is optional", () => {
  assert.deepEqual(cv.validateCvEntry(entry({ category: "solo", year: "", title: "A", venue: "B" })).errors, ["year"]);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "solo", year: "26", title: "A", venue: "B" })).errors, ["year"]);
  const noMonth = cv.validateCvEntry(entry({ category: "solo", title: "A", venue: "B" }));
  assert.deepEqual(noMonth.errors, []);
  assert.deepEqual(noMonth.warnings, ["month"]);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "solo", title: "A", venue: "B", month: "03" })).warnings, []);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "solo", title: "A", venue: "B", month: "02", day: "31" })).errors, ["day"]);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "solo", title: "A", venue: "B", day: "05" })).errors, ["month"]);
});

test("entries need a title, except residencies which need a place", () => {
  assert.deepEqual(cv.validateCvEntry(entry({ category: "group", venue: "B", month: "01" })).errors, ["title"]);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "residency", month: "01" })).errors, ["venue"]);
  assert.deepEqual(cv.validateCvEntry(entry({ category: "residency", venue: "Cité", month: "01" })).errors, []);
});

test("exhibition lines put the place first; art fairs put the fair first", () => {
  assert.equal(cv.formatCvLine(entry({ category: "solo", title: "fOUR Seasons", venue: "UNFRAME Gallery", city: "Seoul", country: "Korea" })), "UNFRAME Gallery, “fOUR Seasons”, Seoul, Korea");
  assert.equal(cv.formatCvLine(entry({ category: "group", title: "FOURWARD", venue: "Kün’s Gallery", city: "Seoul", country: "Korea" })), "Kün’s Gallery, “FOURWARD”, Seoul, Korea");
  assert.equal(cv.formatCvLine(entry({ category: "art-fair", title: "2025 DKAF", venue: "Daejeon Convention Center(DCC)", city: "Daejeon", country: "Korea" })), "“2025 DKAF”, Daejeon Convention Center(DCC), Daejeon, Korea");
  assert.equal(cv.formatCvLine(entry({ category: "education", title: "BFA in Painting", venue: "Hongik University", city: "Seoul", country: "Korea" })), "BFA in Painting, Hongik University, Seoul, Korea");
  assert.equal(cv.formatCvLine(entry({ category: "residency", venue: "Cité internationale des arts", city: "Paris", country: "France" })), "Cité internationale des arts, Paris, France");
});

test("award lines end with the year, like the gallery form", () => {
  assert.equal(cv.formatCvLine(entry({ category: "award", year: "2020", title: "Special Recognition", venue: "Mudeung Art Competition", city: "Gwangju", country: "Korea" })), "Special Recognition, Mudeung Art Competition, Gwangju, Korea, 2020");
});

test("missing parts are left out and old free-text locations still print", () => {
  assert.equal(cv.formatCvLine(entry({ category: "solo", title: "Untitled", venue: "Gallery KNOT" })), "Gallery KNOT, “Untitled”");
  assert.equal(cv.formatCvLine(entry({ category: "solo", title: "Untitled", venue: "Gallery KNOT", location: "Seoul, Korea" })), "Gallery KNOT, “Untitled”, Seoul, Korea");
});

test("an invitational solo show is marked in the chosen language", () => {
  const show = entry({ category: "solo", title: "Bloom", venue: "Gallery UP", city: "Busan", country: "Korea", invitational: true });
  assert.equal(cv.formatCvLine(show), "Gallery UP, “Bloom” (Invitational), Busan, Korea");
  assert.equal(cv.formatCvLine(show, { language: "ko" }), "Gallery UP, “Bloom” (초대), Busan, Korea");
  assert.equal(cv.formatCvLine({ ...show, category: "group" }), "Gallery UP, “Bloom”, Busan, Korea");
});

test("sections come out in CV order, newest first, grouped by year", () => {
  const doc = cv.buildCvDocument([
    entry({ id: "a", category: "solo", year: "2025", month: "03", title: "A", venue: "V" }),
    entry({ id: "b", category: "solo", year: "2026", month: "01", title: "B", venue: "V" }),
    entry({ id: "c", category: "solo", year: "2026", month: "09", title: "C", venue: "V" }),
    entry({ id: "d", category: "education", year: "2015", title: "BFA", venue: "U" }),
    entry({ id: "e", category: "award", year: "2020", title: "Prize", venue: "Org" }),
    entry({ id: "f", category: "residency", year: "2019", venue: "R" }),
    entry({ id: "g", category: "art-fair", year: "2024", title: "Fair", venue: "Hall" }),
  ]);
  assert.deepEqual(doc.sections.map((section) => section.category), ["education", "solo", "art-fair", "award", "residency"]);
  const solo = doc.sections.find((section) => section.category === "solo");
  assert.deepEqual(solo.years.map((group) => [group.year, group.lines.map((line) => line.id)]), [["2026", ["c", "b"]], ["2025", ["a"]]]);
  assert.equal(solo.heading.en, "Solo Exhibitions");
  assert.equal(solo.heading.ko, "개인전");
  assert.equal(doc.sections.find((section) => section.category === "award").yearColumn, false);
});

test("up to 15 group shows print in full; beyond that only the selected ones print as Selected", () => {
  const many = Array.from({ length: 18 }, (_, index) => entry({ id: `g${index}`, category: "group", year: String(2000 + index), month: "01", title: `G${index}`, venue: "V" }));
  const fifteen = cv.buildCvDocument(many.slice(0, 15)).sections[0];
  assert.equal(fifteen.heading.en, "Group Exhibitions");
  assert.equal(fifteen.years.flatMap((group) => group.lines).length, 15);
  assert.equal(cv.needsGroupSelection(many.slice(0, 15)), false);
  assert.equal(cv.needsGroupSelection(many), true);

  const fallback = cv.buildCvDocument(many).sections[0];
  assert.equal(fallback.heading.en, "Selected Group Exhibitions");
  assert.deepEqual(fallback.years.flatMap((group) => group.lines).map((line) => line.id), Array.from({ length: 15 }, (_, index) => `g${17 - index}`));

  const picked = many.map((item, index) => ({ ...item, selected: index < 3 }));
  const chosen = cv.buildCvDocument(picked).sections[0];
  assert.deepEqual(chosen.years.flatMap((group) => group.lines).map((line) => line.id), ["g2", "g1", "g0"]);
  assert.equal(cv.groupSelectionLimit, 15);
});

test("legacy records without a category print as group shows; empty sections are dropped", () => {
  const doc = cv.buildCvDocument([entry({ id: "x", title: "Old", venue: "V" })]);
  assert.deepEqual(doc.sections.map((section) => section.category), ["group"]);
});

test("the U.A.U footer is always on for free CVs and only members may hide it or change the font", () => {
  assert.equal(cv.cvFooterText, "U.A.U | Unframe Artist Unit | https://unframe.kr");
  assert.equal(cv.resolveCvSettings({ hideFooter: true, font: "serif" }, false).hideFooter, false);
  assert.equal(cv.resolveCvSettings({ hideFooter: true, font: "serif" }, false).font, "sans");
  assert.equal(cv.resolveCvSettings({ hideFooter: true, font: "serif" }, true).hideFooter, true);
  assert.equal(cv.resolveCvSettings({ font: "serif" }, true).font, "serif");
  assert.equal(cv.resolveCvSettings({ font: "comic" }, true).font, "sans");
  assert.ok(cv.cvFonts.length >= 5 && cv.cvFonts.length <= 6);
  assert.equal(cv.cvFonts.filter((font) => !font.paid).map((font) => font.id).join(), "sans");
});

test("the name line spaces Korean names and keeps the birth year separate", () => {
  assert.deepEqual(cv.cvNameParts({ nameKo: "홍길동", nameEn: "Gildong Hong", birthYear: "1990" }), { ko: "홍 길 동", en: "Gildong Hong", birth: "b. 1990" });
  assert.deepEqual(cv.cvNameParts({ nameEn: "Gildong Hong" }), { ko: "", en: "Gildong Hong", birth: "" });
  assert.equal(cv.cvNameParts({ birthYear: "96" }).birth, "");
});

test("saved records keep eventDate only when the full date is known", () => {
  assert.equal(cv.toStoredEntry(entry({ category: "solo", year: "2026", month: "03", day: "07", title: "A" })).eventDate, "2026-03-07");
  assert.equal(cv.toStoredEntry(entry({ category: "solo", year: "2026", month: "03", title: "A", eventDate: "2026-01-01" })).eventDate, undefined);
  const legacy = cv.fromStoredEntry({ id: "l", year: "2024", eventDate: "2024-05-21", title: "L" });
  assert.equal(legacy.month, "05");
  assert.equal(legacy.day, "21");
});
