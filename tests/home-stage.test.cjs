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
const model = loadSource("app/home-stage/model.ts", { "../community/activity-model": loadSource("app/community/activity-model.ts") });

// Tuesday 22 December 2026, noon in Seoul. The week runs 21 to 27 December.
const now = new Date("2026-12-22T12:00:00+09:00");
const show = (id, extra = {}) => ({ id, kind: "exhibition", title: `Show ${id}`, galleryId: "g", startDate: "2026-12-01", endDate: "2027-01-10", description: "", artistSlugs: [], ...extra });
const table = (extra = {}) => ({ id: "t", title: "Table", guest: "Guest", place: "Seoul", opensAt: new Date("2026-12-20T00:00:00Z"), closesAt: new Date("2026-12-24T00:00:00Z"), startsAt: new Date("2026-12-26T05:00:00Z"), closed: false, ...extra });
const galleries = [{ id: "g", name: "Gallery", city: "Seoul" }];

test("only current and upcoming shows are news, current ones first", () => {
  const news = model.showNews([show("past", { endDate: "2026-12-21" }), show("later", { startDate: "2027-02-01", endDate: "2027-02-10" }), show("now"), show("newer", { startDate: "2026-12-20" }), show("no-end", { endDate: "" }), show("no-start", { startDate: "" }), show("call", { kind: "opencall" }), show("project", { kind: "project", startDate: "2026-11-01", endDate: "" })], [], galleries, now);
  assert.deepEqual(news.map((item) => [item.key, item.kind, item.status]), [["show:newer", "ex", "now"], ["show:now", "ex", "now"], ["show:project", "pj", "now"], ["show:later", "ex", "soon"]]);
  assert.equal(news[1].dates, "12.01 – 01.10");
  assert.equal(news[1].place, "Gallery, Seoul");
  assert.equal(news[2].dates, "11.01 –");
});

test("a show closes at the end of its last day in Korea", () => {
  assert.equal(model.showStatus(show("a", { endDate: "2026-12-22" }), "2026-12-22"), "now");
  assert.equal(model.showStatus(show("a", { endDate: "2026-12-22" }), "2026-12-23"), null);
});

test("show photos come from the linked works, else one per artist, at most three", () => {
  const artists = ["a", "b", "c", "d"].map((slug) => ({ slug, siteWorks: [{ id: "1", title: "One", imageUrl: `${slug}1` }, { id: "2", title: "Two", imageUrl: `${slug}2`, displayImageUrl: `${slug}2-display` }] }));
  assert.deepEqual(model.showImages(show("x", { artistSlugs: ["a"], workRefs: [{ artistSlug: "a", workId: "2" }] }), artists), ["a2-display"]);
  assert.deepEqual(model.showImages(show("x", { artistSlugs: ["a", "b", "c", "d"] }), artists), ["a1", "b1", "c1"]);
  assert.deepEqual(model.showImages(show("x", { artistSlugs: ["gone"] }), artists), []);
});

test("the schedule holds the rest of this week only", () => {
  const days = model.weekSchedule([show("sun", { startDate: "2026-12-27" }), show("mon", { startDate: "2026-12-28" }), show("gone", { startDate: "2026-12-21" }), show("sat", { startDate: "2026-12-26" })], galleries, [table()], now);
  assert.deepEqual(days.map((entry) => [entry.day, entry.items.map((item) => item.key)]), [["2026-12-26", ["show:sat", "table:t"]], ["2026-12-27", ["show:sun"]]]);
  assert.deepEqual(model.weekSchedule([], galleries, [], now), []);
});

test("studio posts are news for two weeks", () => {
  const post = (id, createdAt) => ({ id, title: id, note: "", authorName: "A", coverUrl: "c", photos: ["c", "p1", "p2", "p3"], createdAt });
  const news = model.studioNews([post("old", new Date("2026-12-01T00:00:00Z")), post("new", new Date("2026-12-20T00:00:00Z"))], now);
  assert.deepEqual(news.map((item) => item.key), ["os:new"]);
  assert.deepEqual(news[0].images, ["c", "p1", "p2"]);
});

test("notices list only what is really open or drawn", () => {
  const base = { tables: [], challenge: null, draws: { challenge: null, studio: null }, now };
  assert.deepEqual(model.homeNotices(base).map((item) => item.key), ["recruit"]);
  const full = model.homeNotices({ ...base, tables: [table(), table({ id: "closed", closed: true }), table({ id: "over", closesAt: new Date("2026-12-21T00:00:00Z") })], challenge: { month: "2026-12", theme: "Light", status: "open" }, draws: { challenge: { period: "2026-11", theme: "Water", confirmedAt: new Date("2026-12-01T03:00:00Z") }, studio: { period: "2026-12-14", confirmedAt: new Date("2026-12-21T03:00:00Z") } } });
  assert.deepEqual(full.map((item) => item.key), ["recruit", "table:t", "challenge", "studio-draw", "challenge-draw"]);
  assert.equal(model.openChallenge({ month: "2026-11", theme: "Old", status: "open" }, now), null);
  assert.equal(model.openChallenge({ month: "2026-12", theme: "Light", status: "closed" }, now), null);
});

test("open calls stand right after the artist recruitment", () => {
  const notices = model.homeNotices({ tables: [], challenge: null, draws: { challenge: null, studio: null }, calls: [{ id: "a", title: "봄 단체전" }], now });
  assert.deepEqual(notices.map((item) => [item.key, item.subject, item.href]), [["recruit", "", "/recruit"], ["opencall:a", "봄 단체전", "/radar#opportunities"]]);
});

test("works are newest first and lanes repeat far enough to loop", () => {
  const works = ["work-1790576882832", "imported", "work-1790576972952"].map((id) => ({ id }));
  assert.deepEqual(model.newestWorks(works).map((work) => work.id), ["work-1790576972952", "work-1790576882832", "imported"]);
  const lanes = model.flowLanes([0, 1, 2, 3, 4, 5]);
  assert.equal(lanes.length, 3);
  assert.ok(lanes.every((lane) => lane.length >= 9 && new Set(lane).size === 2));
});
