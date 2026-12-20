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
const { handleMailTest } = loadSource("app/server/mail-test-handler.ts");
const { findNowShowing } = loadSource("app/server/now-showing.ts");

const now = new Date("2026-12-20T03:00:00Z");
const row = (id, startDate, endDate, extra = {}) => ({ id, title: id, kind: "exhibition", startDate, endDate, ...extra });
const find = (rows, profile = null, at = now, challenges = {}) => findNowShowing({ list: async () => rows, readProfile: async () => profile, readChallenge: async (month) => challenges[month] || null }, at);

test("the current record that opened last is chosen", async () => {
  const found = await find([row("old", "2026-11-01", "2026-12-31"), row("new", "2026-12-10", "2027-01-10"), row("past", "2026-12-15", "2026-12-19"), row("next", "2026-12-21", "2027-01-10")]);
  assert.equal(found.id, "new");
});

test("first and last days count, in Korean time", async () => {
  assert.equal((await find([row("a", "2026-12-20", "2026-12-20")])).id, "a");
  // 15:30 UTC on the 20th is already the 21st in Korea.
  assert.equal(await find([row("a", "2026-12-20", "2026-12-20")], null, new Date("2026-12-20T15:30:00Z")), null);
});

test("open calls, undated and open-ended exhibitions are left out; open-ended projects stay", async () => {
  assert.equal(await find([row("call", "2026-12-01", "2026-12-31", { kind: "opencall" }), row("none", "", ""), row("noend", "2026-12-01", ""), row("blank", "2026-12-01", "2026-12-31", { title: " " })]), null);
  assert.equal((await find([row("p", "2026-12-01", "", { kind: "project" })])).kind, "project");
  assert.equal(await find([]), null);
});

test("the image is the exhibited work, then the artist's first work, else none", async () => {
  const profile = { siteWorks: [{ id: "w1", title: "A", imageUrl: "https://a/1.jpg" }, { id: "w2", title: "B", imageUrl: "https://a/2.jpg" }] };
  const on = (extra) => find([row("a", "2026-12-01", "2026-12-31", extra)], profile);
  assert.equal((await on({ workRefs: [{ artistSlug: "p", workId: "w2" }] })).imageUrl, "https://a/2.jpg");
  assert.equal((await on({ artistSlugs: ["p"] })).imageUrl, "https://a/1.jpg");
  assert.equal((await on({})).imageUrl, undefined);
});

test("the open challenge fills in only when no exhibition or project is on", async () => {
  const open = { "2026-12": { theme: " 빛 ", status: "open" } };
  assert.deepEqual(await find([], null, now, open), { id: "2026-12", kind: "challenge", title: "이달의 챌린지: 빛", startDate: "2026-12-01", endDate: "2026-12-31" });
  assert.equal((await find([row("a", "2026-12-01", "2026-12-31")], null, now, open)).id, "a");
  for (const challenge of [{ theme: "빛", status: "closed" }, { theme: "빛", status: "drawn" }, { theme: "", status: "open" }]) assert.equal(await find([], null, now, { "2026-12": challenge }), null);
  // Already January in Korea.
  assert.equal(await find([], null, new Date("2026-12-31T16:00:00Z"), open), null);
  assert.equal((await find([], null, now, { "2026-12": { theme: "빛", status: "open" } })).endDate, "2026-12-31");
});
