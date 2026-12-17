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
const activity = loadSource("app/community/activity-model.ts");
const programs = loadSource("app/programs/programs-model.ts", { "../community/activity-model": activity });
const credits = loadSource("app/credits/credit-model.ts");

const sequence = (...values) => { let at = 0; return () => values[at++ % values.length]; };

test("each artist is drawn at most once, and last time's winners sit out", () => {
  const entries = [{ uid: "a", at: 1 }, { uid: "a", at: 5 }, { uid: "b" }, { uid: "c" }, { uid: "d" }, { uid: "e" }];
  const result = programs.drawWinners(entries, ["d", "e"], 3, () => 0);
  assert.equal(result.poolSize, 5);
  assert.equal(result.winners.length, 3);
  assert.deepEqual(result.winners.map((w) => w.uid).sort(), ["a", "b", "c"]);
  assert.equal(result.filledFromRested, false);
  assert.equal(result.winners.find((w) => w.uid === "a").at, 5, "an artist's latest post stands");
});

test("when too few others took part, the seats left are drawn from those resting", () => {
  const result = programs.drawWinners([{ uid: "a" }, { uid: "r1" }, { uid: "r2" }], ["r1", "r2"], 3, sequence(0.9, 0.1));
  assert.equal(result.winners[0].uid, "a");
  assert.equal(result.winners.length, 3);
  assert.equal(result.filledFromRested, true);
  assert.equal(programs.drawWinners([], [], 3).winners.length, 0);
});

test("the draw gives every artist a chance", () => {
  const counts = { a: 0, b: 0, c: 0, d: 0 };
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let run = 0; run < 4000; run += 1) for (const winner of programs.drawWinners(Object.keys(counts).map((uid) => ({ uid })), [], 1, random).winners) counts[winner.uid] += 1;
  for (const value of Object.values(counts)) assert.ok(value > 850 && value < 1150, `fair share: ${value}`);
});

test("a process post is a video with a cover, or three photos or more", () => {
  assert.throws(() => programs.normalizeStudioDraft({ title: "x", photos: ["https://a/1.jpg", "https://a/2.jpg"] }), /media/);
  assert.equal(programs.normalizeStudioDraft({ title: " 과정 ", photos: ["https://a/1.jpg", "https://a/2.jpg", "https://a/3.jpg"] }).coverUrl, "https://a/1.jpg");
  const video = programs.normalizeStudioDraft({ title: "영상", videoUrl: "https://a/v.mp4", coverUrl: "https://a/c.jpg" });
  assert.equal(video.videoUrl, "https://a/v.mp4");
  assert.throws(() => programs.normalizeStudioDraft({ title: "", videoUrl: "https://a/v.mp4", coverUrl: "https://a/c.jpg" }), /title/);
  assert.throws(() => programs.normalizeEntryDraft({ title: "x", imageUrl: "http://a" }), /image/);
});

test("weeks and months are Korean time", () => {
  assert.equal(programs.previousMonth("2027-01"), "2026-12");
  assert.equal(programs.previousWeek("2026-12-14"), "2026-12-07");
  assert.equal(programs.isWeekKey("2026-12-14"), true);
  assert.equal(programs.isWeekKey("2026-12-15"), false);
  assert.equal(programs.weekLabel("2026-12-14"), "12월 셋째 주");
  assert.equal(programs.inWeek(new Date("2026-12-13T15:30:00Z"), "2026-12-14"), true);
  assert.equal(programs.inWeek(new Date("2026-12-13T14:30:00Z"), "2026-12-14"), false);
});

test("the notice carries the draw date, the winners and the resting rule", () => {
  const notice = programs.drawNotice({ kind: "challenge", period: "2026-12", theme: "빛", drawnAt: new Date("2026-12-31T03:00:00Z"), winners: [{ name: "김작가", title: "새벽" }], poolSize: 12, restedCount: 2, filledFromRested: false, editorAward: { name: "이작가" } });
  assert.equal(notice.title, "[테마 챌린지] 12월 '빛' 추첨 결과");
  assert.match(notice.body, /추첨일: 2026년 12월 31일/);
  assert.match(notice.body, /김작가 「새벽」/);
  assert.match(notice.body, /3 크레딧/);
  assert.match(notice.body, /한 번 쉬었어요/);
  assert.match(notice.body, /에디터 상/);
  const studio = programs.drawNotice({ kind: "studio", period: "2026-12-14", drawnAt: new Date("2026-12-21T01:00:00Z"), winners: [{ name: "A" }], poolSize: 1, restedCount: 0, filledFromRested: false });
  assert.match(studio.title, /오픈 스튜디오\] 12월 셋째 주/);
  assert.doesNotMatch(studio.body, /쉬/);
});

test("credit prices follow the tool, and translation by length", () => {
  assert.equal(credits.priceFor("translate", { text: "가".repeat(600) }).cost, 1);
  assert.equal(credits.priceFor("translate", { text: "가".repeat(601) }).reason, "translate_long");
  assert.equal(credits.priceFor("note_polish", { text: "작가노트" }).cost, 2);
  assert.throws(() => credits.priceFor("note_polish", { text: "" }), /missing/);
  assert.throws(() => credits.priceFor("note_polish", { text: "x".repeat(3001) }), /long/);
  assert.throws(() => credits.priceFor("boost_ranking", {}), /tool/);
  for (const tool of credits.creditTools) assert.ok(credits.buildPrompt(tool.id, Object.fromEntries(tool.fields.map((f) => [f.id, "x"]))).user.length > 20);
});

test("firestore.rules charges the same prices", () => {
  const rules = readFileSync("firestore.rules", "utf8");
  for (const [reason, price] of Object.entries(credits.spendPrices)) assert.match(rules, new RegExp(`'${reason}': ${price}[,\\s}]`), reason);
});
