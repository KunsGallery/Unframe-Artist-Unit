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
const model = loadSource("app/unframe-calls/model.ts");
const { readUnframeCalls } = loadSource("app/server/unframe-calls.ts", { "./public-firestore": loadSource("app/server/public-firestore.ts"), "../unframe-calls/model": model });

const now = new Date("2026-12-24T07:00:00Z");
const call = (id, extra = {}) => model.readUnframeCall({ id, title: `Call ${id}`, status: "open", isVisible: true, applicationStartAt: "2026-12-01T00:00:00Z", applicationEndAt: "2026-12-31T14:59:00Z", ...extra });

test("drafts, hidden, archived and untitled calls never pass", () => {
  for (const extra of [{ status: "draft" }, { status: "archived" }, { isVisible: false }, { title: " " }]) assert.equal(call("x", extra), null);
  // join.unframe.kr reads a missing status as open.
  assert.equal(model.callState(call("x", { status: undefined }), now), "open");
});

test("only the fields a visitor may see are kept", () => {
  const read = call("a", { applicantDataPurges: [{ by: "someone" }], notificationSettings: {}, posterUrl: "javascript:alert(1)", introText: "첫 문단\n이어짐\n\n둘째 문단" });
  assert.deepEqual(Object.keys(read).sort(), ["announcesAt", "closedEarly", "closesAt", "createdAt", "id", "opensAt", "posterUrl", "subtitle", "summary", "title"]);
  assert.equal(read.posterUrl, "");
  assert.equal(read.summary, "첫 문단 이어짐");
});

test("the state follows the clock and an early close wins", () => {
  assert.equal(model.callState(call("a"), now), "open");
  assert.equal(model.callState(call("a", { applicationStartAt: "2026-12-25T00:00:00Z" }), now), "soon");
  assert.equal(model.callState(call("a"), new Date("2026-12-31T14:59:01Z")), "closed");
  assert.equal(model.callState(call("a", { status: "closed" }), now), "closed");
  assert.equal(model.callState(call("a", { applicationStartAt: null, applicationEndAt: null }), now), "open");
});

test("open calls come first by nearest deadline, past ones last, latest first", () => {
  const calls = [call("old", { applicationEndAt: "2026-05-01T00:00:00Z" }), call("late"), call("next", { applicationStartAt: "2027-01-02T00:00:00Z", applicationEndAt: "2027-02-01T00:00:00Z" }), call("near", { applicationEndAt: "2026-12-26T00:00:00Z" }), call("recent", { applicationEndAt: "2026-11-27T14:59:00Z" })];
  assert.deepEqual(model.sortCalls(calls, now).map((item) => item.id), ["near", "late", "next", "recent", "old"]);
});

test("days are counted on the Korean calendar", () => {
  // 14:59 UTC on the 31st is 23:59 in Seoul.
  assert.equal(model.daysLeft("2026-12-31T14:59:00Z", now), 7);
  assert.equal(model.daysLeft("2026-12-24T14:59:00Z", new Date("2026-12-23T15:30:00Z")), 0);
  assert.equal(model.callDay("2026-12-24T15:30:00Z"), "2026-12-25");
  assert.equal(model.daysLeft("", now), null);
});

test("one current call opens the open call page; several open their own application", () => {
  const one = call("a"), two = call("b c");
  assert.equal(model.callHref(one, [one], now), "https://join.unframe.kr/opencall");
  assert.equal(model.callHref(two, [one, two], now), "https://join.unframe.kr/opencall/apply?openCallId=b%20c");
});

test("the server asks only for public fields and throws when the list can't be read", async () => {
  let asked;
  const documents = [{ name: "projects/p/openCalls/one", fields: { title: { stringValue: "One" }, status: { stringValue: "open" }, isVisible: { booleanValue: true }, applicationEndAt: { stringValue: "2026-12-31T14:59:00Z" }, createdAt: { timestampValue: "2026-11-01T00:00:00Z" } } }, { name: "projects/p/openCalls/draft", fields: { title: { stringValue: "Draft" }, status: { stringValue: "draft" } } }];
  const calls = await readUnframeCalls(async (url) => { asked = new URL(url); return { ok: true, json: async () => ({ documents }) }; });
  assert.deepEqual(calls.map((item) => item.id), ["one"]);
  assert.equal(calls[0].createdAt, "2026-11-01T00:00:00.000Z");
  assert.ok(!asked.searchParams.getAll("mask.fieldPaths").some((field) => /purge|notification|terms/i.test(field)));
  await assert.rejects(readUnframeCalls(async () => ({ ok: false, status: 503 })));
  assert.deepEqual(await readUnframeCalls(async () => ({ ok: true, json: async () => ({}) })), []);
});
