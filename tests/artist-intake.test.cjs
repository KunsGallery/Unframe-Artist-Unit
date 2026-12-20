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
const intake = loadSource("app/artist/artist-intake.ts");
const fairs = loadSource("app/artist/art-fairs.ts");

test("the public name is the stage name when the artist uses one", () => {
  assert.deepEqual(intake.publicArtistNames({ legalNameKo: "한지우", legalNameEn: "Jiwoo Han" }), { ko: "한지우", en: "Jiwoo Han" });
  assert.deepEqual(intake.publicArtistNames({ legalNameKo: "한지우", useStageName: true, stageNameKo: "지우한", stageNameEn: "JIWOO HAN" }), { ko: "지우한", en: "JIWOO HAN" });
  assert.deepEqual(intake.publicArtistNames({ legalNameKo: "한지우", useStageName: true, stageNameEn: "JIWOO" }), { ko: "JIWOO", en: "JIWOO" });
  assert.deepEqual(intake.publicArtistNames({ legalNameKo: "한지우", useStageName: true }), { ko: "한지우", en: "" });
});

test("instagram handles accept @, links and plain ids", () => {
  assert.equal(intake.normalizeInstagram("@jiwoo.studio"), "jiwoo.studio");
  assert.equal(intake.normalizeInstagram("https://www.instagram.com/jiwoo_han/"), "jiwoo_han");
  assert.equal(intake.isInstagramHandle("j"), false);
  assert.equal(intake.isInstagramHandle("@한글"), false);
});

test("work sizes read height × width × depth and the unit", () => {
  assert.equal(intake.formatWorkSize({ sizeHeight: "53", sizeWidth: "45.5", sizeUnit: "cm" }), "53 × 45.5 cm");
  assert.equal(intake.formatWorkSize({ sizeHeight: "300", sizeWidth: "200", sizeDepth: "40", sizeUnit: "mm" }), "300 × 200 × 40 mm");
  assert.deepEqual(intake.workProblems({ title: "A", imageUrl: "x", year: "2025", medium: "Oil", sizeHeight: "53", sizeWidth: "45.5", sizeDepth: "a", frame: "framed" }), ["depth"]);
  assert.deepEqual(intake.workProblems({ title: "A", imageUrl: "x", year: "2025", medium: "Oil", sizeHeight: "53", sizeWidth: "45.5" }), ["frame"]);
});

test("earlier sizes and materials come back most used first", () => {
  const works = [
    { id: "1", title: "A", medium: "캔버스에 유채", sizeHeight: "53", sizeWidth: "45.5", sizeUnit: "cm" },
    { id: "2", title: "B", medium: "캔버스에 유채", sizeHeight: "53", sizeWidth: "45.5", sizeUnit: "cm" },
    { id: "3", title: "C", medium: "종이에 먹", sizeHeight: "72.7", sizeWidth: "60.6", sizeUnit: "cm" },
  ];
  assert.deepEqual(intake.previousValues(works, "medium", "").map((item) => item.value), ["캔버스에 유채", "종이에 먹"]);
  assert.deepEqual(intake.previousValues(works, "medium", "먹").map((item) => item.value), ["종이에 먹"]);
  const sizes = intake.previousSizes(works, "5");
  assert.equal(sizes.length, 1);
  assert.equal(sizes[0].label, "53 × 45.5 cm");
  assert.equal(sizes[0].count, 2);
});

test("exhibition length counts both the first and the last day", () => {
  assert.equal(intake.exhibitionDays("2026-03-01", "2026-03-03"), 3);
  assert.equal(intake.exhibitionDays("2026-03-03", "2026-03-01"), 0);
  assert.equal(intake.exhibitionDays("2026-03-01", ""), 0);
});

test("pages open one after another as each is filled", () => {
  const empty = intake.intakeSteps({});
  assert.equal(intake.reachableStep(empty), 0);
  const work = (id) => ({ id, title: `W${id}`, imageUrl: "https://img" });
  const profile = {
    profileImageUrl: "https://img", bio: "밤의 식물과 빛을 그려요",
    artistIntake: { legalNameKo: "한지우", instagram: "@jiwoo" },
    siteWorks: [1, 2, 3, 4, 5, 6].map(String).map(work),
    siteExhibitions: [{ id: "e", year: "2025", category: "solo", title: "밤의 정원" }],
  };
  const steps = intake.intakeSteps(profile);
  assert.deepEqual(steps.map((step) => step.done), [true, true, true, false, false, false]);
  assert.equal(intake.reachableStep(steps), 3);
  const stage = intake.intakeSteps({ ...profile, artistIntake: { ...profile.artistIntake, useStageName: true } });
  assert.equal(stage[0].done, false);
});

test("fair suggestions find short names, Korean initials and aliases", () => {
  assert.equal(fairs.searchArtFairs("K")[0].id, "kiaf-seoul");
  assert.ok(fairs.searchArtFairs("ㅋㅇ").some((fair) => fair.id === "kiaf-seoul"));
  assert.ok(fairs.searchArtFairs("아트부").some((fair) => fair.id === "art-busan"));
  assert.ok(fairs.searchArtFairs("frieze").length >= 4);
  assert.equal(fairs.exactArtFair("KIAF 2025").id, "kiaf-seoul");
  assert.equal(fairs.exactArtFair("대구아트페어").id, "daegu-international-art-fair");
  assert.equal(fairs.exactArtFair("없는 페어"), undefined);
  assert.equal(fairs.nearArtFairs("아트부싼")[0].id, "art-busan");
  assert.deepEqual(fairs.fairPlace(fairs.builtInArtFairs[0]), { city: "서울", country: "한국" });
});

test("older free-text sizes fill the height and width, and unclear ones stay empty", () => {
  const read = (dimensions, extra = {}) => { const { sizeHeight, sizeWidth, sizeDepth, sizeUnit } = intake.withWorkSize({ id: "w", title: "A", dimensions, ...extra }); return [sizeHeight, sizeWidth, sizeDepth, sizeUnit]; };
  assert.deepEqual(read("116.8 × 91 cm"), ["116.8", "91", "", "cm"]);
  assert.deepEqual(read("530x340mm"), ["530", "340", "", "mm"]);
  assert.deepEqual(read("53 X 45.5 * 3"), ["53", "45.5", "3", "cm"]);
  for (const text of ["", "10호", "가변 크기", "53cm x 34cm 액자 포함", "21 x 29 inch"]) assert.deepEqual(read(text), [undefined, undefined, undefined, undefined], text);
  assert.deepEqual(read("116.8 × 91 cm", { sizeHeight: "53", sizeWidth: "34" }).slice(0, 2), ["53", "34"]);
  assert.equal(intake.hasWorkSize({ sizeHeight: "53", sizeWidth: "" }), false);
  assert.equal(intake.hasWorkSize({ sizeHeight: "53", sizeWidth: "34" }), true);
});
