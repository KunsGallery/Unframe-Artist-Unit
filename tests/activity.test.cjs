const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path, localModules = {}) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => (name in localModules ? localModules[name] : require(name));
  new Function("module", "exports", "require", compiled)(module, module.exports, localRequire);
  return module.exports;
}
const m = loadSource("app/community/activity-model.ts");
const now = new Date("2026-12-17T03:00:00Z");
const day = (n) => new Date(now.getTime() - n * 86400000);
const emptyCommunity = { posts: [], comments: [], votes: [], accountCreated: {} };
const base = (over = {}) => ({ now, uid: "me", slug: "me-slug", works: [], exhibitions: [], engagements: [], offlineDates: [], ledger: null, community: emptyCommunity, ...over });

test("the parts add up to 100 + 20 = 120", () => {
  assert.equal(m.activityParts.reduce((sum, part) => sum + part.max, 0), 100);
  assert.equal(m.communityParts.reduce((sum, part) => sum + part.max, 0), 20);
  assert.equal(m.scoreMax, 120);
});

test("works already there at the first count are a baseline and earn nothing", () => {
  const first = m.activityScore(base({ works: [{ id: "a", title: "A", year: "2026" }, { id: "b", title: "B", year: "2026" }] }));
  assert.equal(first.parts.works, 0);
  assert.equal(first.ledger.works.a.seenAt, "baseline");
  const later = new Date(now.getTime() + 7 * 86400000);
  const second = m.activityScore(base({ now: later, ledger: first.ledger, works: [{ id: "a", title: "A", year: "2026" }, { id: "b", title: "B", year: "2026" }, { id: "c", title: "C", year: "2026" }, { id: "old", title: "Old", year: "2019" }] }));
  assert.equal(second.counts.newWorks, 1, "only the new work made this year or last counts");
  assert.equal(second.parts.works, 3);
});

test("a re-upload of the same title and year is not a new work", () => {
  const first = m.activityScore(base({ works: [{ id: "a", title: "Blue Room", year: "2026" }] }));
  const second = m.activityScore(base({ ledger: first.ledger, works: [{ id: "a2", title: "blue  room", year: "2026" }] }));
  assert.equal(second.counts.newWorks, 0);
  assert.equal(second.ledger.works.a2.seenAt, "reupload");
});

test("one recent show gives 15 and fills the work mark; education does not count", () => {
  const r = m.activityScore(base({ exhibitions: [{ id: "s", category: "solo", eventDate: "2026-11-20" }, { id: "e", category: "education", eventDate: "2026-11-01" }, { id: "old", category: "group", eventDate: "2025-01-01" }] }));
  assert.equal(r.counts.newExhibitions, 1);
  assert.equal(r.parts.exhibitions, 15);
  assert.equal(r.marks.work, true);
});

test("cheers and visits count distinct people, never the artist", () => {
  const ev = (actorUid, action) => ({ actorUid, action, targetType: "artist", targetId: "me-slug", at: day(3) });
  const r = m.activityScore(base({ engagements: [ev("x", "like"), ev("x", "save"), ev("y", "follow"), ev("me", "like"), ev("v1", "view"), ev("v2", "view"), ev("v3", "view"), ev("me", "view")] }));
  assert.equal(r.counts.cheers, 2);
  assert.equal(r.parts.cheers, 2);
  assert.equal(r.counts.visitors, 3);
  assert.equal(r.parts.visits, 2);
});

test("offline and note marks", () => {
  const r = m.activityScore(base({ offlineDates: [m.kstDay(day(10)), m.kstDay(day(200))], statement: "가".repeat(200) }));
  assert.equal(r.parts.offline, 5);
  assert.equal(r.marks.meet, true);
  assert.equal(r.parts.note, 5);
  const short = m.activityScore(base({ statement: "짧은 노트" }));
  assert.equal(short.parts.note, 0);
});

test("community points need a reply from another artist and skip notices", () => {
  const created = { me: day(400), you: day(400), fresh: day(5) };
  const community = {
    posts: [{ id: "p1", authorUid: "me", board: "note", createdAt: day(2) }, { id: "p2", authorUid: "me", board: "note", createdAt: day(3) }, { id: "n", authorUid: "me", board: "notice", createdAt: day(2) }, { id: "q", authorUid: "you", board: "ask", createdAt: day(4) }],
    comments: [
      { id: "c1", postId: "p1", authorUid: "you", body: "좋은 작업이네요. 재료가 궁금합니다 어떤 종이인가요?", createdAt: day(1) },
      { id: "c2", postId: "p2", authorUid: "fresh", body: "새로 온 계정의 댓글이라 받은 반응으로는 안 쳐요.", createdAt: day(1) },
      { id: "c3", postId: "q", authorUid: "me", body: "저는 보통 아르쉬 300g 종이를 써요. 번짐이 적어요.", createdAt: day(3) },
      { id: "c4", postId: "q", authorUid: "me", body: "짧음", createdAt: day(3) },
    ],
    votes: [],
    accountCreated: created,
  };
  const r = m.communityScore("me", community, now);
  assert.equal(r.posts, 6, "p1 and p2 both got a reply from another artist");
  assert.equal(r.comments, 1, "the short comment and comments on my own posts don't count");
  assert.equal(r.received, 1, "the 5-day-old account's reply is not counted as received");
  assert.ok(r.total <= 20);
});

test("editor picks split into this month's stamp and history", () => {
  assert.deepEqual(m.splitEditorPicks(["2026-10", "2026-12", "2026-08"], now), { current: "2026-12", history: ["2026-10", "2026-08"] });
  assert.deepEqual(m.splitEditorPicks(undefined, now), { current: "", history: [] });
});

test("markCount counts filled cells", () => {
  assert.equal(m.markCount({ work: true, steady: false, meet: true, community: true }), 3);
  assert.equal(m.markCount(null), 0);
});

test("a theme challenge entry or open studio post counts as an active week", () => {
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const old = new Date(now.getTime() - 200 * 24 * 60 * 60 * 1000);
  const result = m.activityScore(base({ programDates: [now, lastWeek, old] }));
  assert.equal(result.counts.activeWeeks, 2);
});
