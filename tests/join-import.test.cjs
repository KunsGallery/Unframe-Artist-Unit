const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path, deps = {}) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, (name) => deps[name] ?? require(name));
  return module.exports;
}
const intake = loadSource("app/artist/artist-intake.ts");
const model = loadSource("app/join-import/model.ts", { "../artist/artist-intake": intake, "../orb-payout/model": loadSource("app/orb-payout/model.ts") });
const server = loadSource("app/server/join-import.ts");

// Made-up artist: nothing here comes from a real application.
const answer = {
  profile: { realName: "한예시", birthYear: "1990", phone: "01000000000", snsLink: "https://www.instagram.com/example.studio/?hl=ko" },
  applications: [
    { id: "app2", name: "한예시", englishName: "Example Han", stageName: "예시", otherLink: "https://example.com", artistStatement: "예시 작가노트", works: [{ index: 0, title: "예시 작품", material: "캔버스에 유채", year: "2026", size: "53 x 45.5 cm", previewUrl: "https://signed.example/a" }, { index: 1, title: "사진 없는 작품", material: "종이", year: "미상", size: "가변 크기", previewUrl: "javascript:x" }] },
    { id: "app1", artistStatement: "옛 작가노트", works: [{ index: 0, title: "예시  작품", material: "유채", year: "2026", size: "53 x 45.5 cm" }] },
  ],
};
const found = model.readJoinFound(answer);
const allKeys = ["legalNameKo", "legalNameEn", "stageName", "birthYear", "phone", "instagram", "website", "statement"];

test("join's answer becomes profile details, the newest application first", () => {
  assert.deepEqual({ ...found, works: found.works.length }, { legalNameKo: "한예시", legalNameEn: "Example Han", birthYear: "1990", phone: "01000000000", stageName: "예시", instagram: "example.studio", website: "https://example.com", statement: "예시 작가노트", works: 3 });
  assert.equal(found.works[1].previewUrl, "");
  assert.deepEqual(model.readJoinFound(null).works, []);
  // Only basic details, no application.
  const basic = model.readJoinFound({ profile: { realName: "Example Han", snsLink: "@example" }, applications: [] });
  assert.deepEqual([basic.legalNameKo, basic.legalNameEn, basic.instagram], ["", "Example Han", "example"]);
});

test("an empty profile gets everything, and the size is split into numbers", () => {
  const works = model.workChoices(found, null).map((item) => model.toSiteWork(item.work, { imageUrl: "https://assets.example/a.jpg" }));
  const patch = model.importPatch(found, allKeys, works, null);
  assert.deepEqual(patch.intake, { legalNameKo: "한예시", legalNameEn: "Example Han", birthYear: "1990", phone: "01000000000", instagram: "example.studio", website: "https://example.com", stageNameKo: "예시", useStageName: true });
  assert.equal(patch.artistStatement, "예시 작가노트");
  assert.equal(patch.siteWorks.length, 2, "the same work from two applications comes once");
  assert.deepEqual([patch.siteWorks[0].sizeHeight, patch.siteWorks[0].sizeWidth, patch.siteWorks[0].sizeUnit], ["53", "45.5", "cm"]);
  assert.deepEqual([patch.siteWorks[1].year, patch.siteWorks[1].dimensions], ["", "가변 크기"]);
  assert.ok(!("salePrice" in patch.siteWorks[0]));
});

test("what the artist already wrote is never replaced, even when picked", () => {
  const current = { artistIntake: { legalNameKo: "본인이 쓴 이름", stageNameEn: "MINE", useStageName: false }, artistStatement: "직접 쓴 노트", websiteUrl: "https://mine.example", siteWorks: [{ id: "a", title: "예시 작품", year: "2026" }, { id: "b", title: "다른 작품" }] };
  assert.deepEqual(model.fieldChoices(found, current).filter((item) => item.taken).map((item) => item.key), ["legalNameKo", "stageName", "website", "statement"]);
  assert.deepEqual(model.workChoices(found, current).map((item) => item.taken), [true, false]);
  const patch = model.importPatch(found, allKeys, [model.toSiteWork(found.works[1])], current);
  assert.deepEqual(Object.keys(patch.intake).sort(), ["birthYear", "instagram", "legalNameEn", "phone"]);
  assert.equal(patch.artistStatement, "");
  assert.deepEqual(patch.siteWorks.map((work) => work.id), ["a", "b", "join-app2-1"]);
});

test("links typed by hand are read for what they are", () => {
  const read = (...links) => { const { instagram, website } = model.readJoinFound({ profile: { snsLink: links[0] }, applications: [{ id: "a", otherLink: links[1] }] }); return [instagram, website]; };
  assert.deepEqual(read("www.instagram.com/foo", ""), ["foo", ""]);
  assert.deepEqual(read("https://instagram.com/foo?igsh=1", "blog.example.com/me"), ["foo", "https://blog.example.com/me"]);
  assert.deepEqual(read("www.mysite.com", "https://instagram.com/real"), ["real", "https://www.mysite.com"]);
  assert.deepEqual(read("kim.studio", ""), ["kim.studio", ""]);
  assert.deepEqual(read("https://www.instagram.com/p/abc/", ""), ["", ""]);
});

test("untitled works are told apart by size", () => {
  const untitled = (size, index) => ({ index, title: "무제", material: "유채", year: "2024", size });
  const three = model.readJoinFound({ applications: [{ id: "n", works: [untitled("53 x 45 cm", 0), untitled("53 x 45 cm", 1), untitled("100 x 80 cm", 2)] }, { id: "o", works: [untitled("53 x 45 cm", 0)] }] });
  assert.deepEqual(model.workChoices(three, null).map((item) => item.id), ["join-n-0", "join-n-1", "join-n-2"]);
  assert.deepEqual(model.workChoices(three, { siteWorks: [{ id: "z", title: "무제", year: "2024", dimensions: "100 × 80 cm" }] }).map((item) => item.taken), [false, false, true]);
  assert.deepEqual(model.workChoices(three, { siteWorks: [{ id: "z", title: "무제" }] }).map((item) => item.taken), [true, true, true]);
});

test("importing twice adds nothing, and unticked items stay out", () => {
  const work = model.toSiteWork(found.works[0]);
  const again = model.importPatch(found, [], [work], { siteWorks: [work] });
  assert.deepEqual([again.count, again.siteWorks], [0, null]);
  assert.deepEqual(model.importPatch(found, ["phone"], [], null).intake, { phone: "01000000000" });
});

test("join is asked with the artist's own token, and photos only come from join's store", async () => {
  let sent;
  const result = await server.askJoin("token", { action: "preview" }, async (url, init) => { sent = { url, init }; return { status: 404, json: async () => ({ code: "no-account" }) }; });
  assert.deepEqual(result, { status: 404, body: { code: "no-account" } });
  assert.equal(sent.init.headers.authorization, "Bearer token");
  assert.match(sent.url, /^https:\/\/join\.unframe\.kr\//);
  const id = "a".repeat(32);
  for (const good of [`https://${id}.r2.cloudflarestorage.com/b/k?X-Amz-Signature=1`, `https://bucket.${id}.r2.cloudflarestorage.com/k`]) assert.ok(server.isJoinFile(good));
  for (const bad of ["http://localhost/x", `https://${id}.r2.cloudflarestorage.com.evil.example/k`, "https://169.254.169.254/", "x", null]) assert.ok(!server.isJoinFile(bad));
});

test("the thank-you is three Orbs under one fixed entry per artist", () => {
  assert.equal(model.importOrbs, 3);
  assert.equal(model.importEntryId("u1"), "join_import_u1");
});
