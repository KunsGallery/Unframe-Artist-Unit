const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");

function load(path) {
  const source = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, require);
  return mod.exports;
}
const season = load("app/opening-season/model.ts");
const invite = load("app/invites/model.ts");
const day = 86400000;

test("scores: votes 50, follows 30, visits 20, each scaled to the leader; self and repeats don't count", () => {
  const s = { ...season.emptySeason("s1"), startsAt: new Date("2027-01-01T00:00:00+09:00"), endsAt: new Date("2027-01-15T00:00:00+09:00") };
  const at = new Date("2027-01-05T00:00:00+09:00"), late = new Date("2027-02-01T00:00:00+09:00");
  const entries = [{ seasonId: "s1", uid: "a", slug: "a", name: "가" }, { seasonId: "s1", uid: "b", slug: "b", name: "나" }];
  const ballots = [{ voterUid: "x", picks: ["a", "b"] }, { voterUid: "y", picks: ["a", "a"] }, { voterUid: "a", picks: ["a"] }];
  const events = [
    { actorUid: "x", action: "follow", targetType: "artist", targetId: "b", at },
    { actorUid: "y", action: "follow", targetType: "artist", targetId: "b", at, active: false },
    { actorUid: "b", action: "follow", targetType: "artist", targetId: "b", at },
    { actorUid: "x", action: "view", targetType: "artist", targetId: "a", at },
    { actorUid: "x", action: "view", targetType: "artist", targetId: "a", at },
    { actorUid: "z", action: "view", targetType: "artist", targetId: "a", at: late },
  ];
  const rows = season.computeScores(s, entries, ballots, events);
  const a = rows.find(r => r.slug === "a"), b = rows.find(r => r.slug === "b");
  assert.equal(a.votes, 2); assert.equal(b.votes, 1);
  assert.equal(b.follows, 1); assert.equal(a.follows, 0);
  assert.equal(a.visits, 1);
  assert.deepEqual(a.parts, { votes: 50, follows: 0, visits: 20 });
  assert.deepEqual(b.parts, { votes: 25, follows: 30, visits: 0 });
  assert.equal(rows[0].slug, "a");
});

test("season dates and checks", () => {
  assert.equal(season.toKstInput(new Date("2027-01-05T01:00:00Z")), "2027-01-05T10:00");
  assert.equal(season.fromKstInput("2027-01-05T10:00").toISOString(), "2027-01-05T01:00:00.000Z");
  assert.equal(season.fromKstInput("nope"), null);
  assert.deepEqual(season.seasonProblems(season.emptySeason("Bad")), ["id", "title", "dates"]);
  const now = new Date();
  assert.ok(season.seasonOpen({ published: true, startsAt: new Date(now - day), endsAt: new Date(+now + day) }, now));
  assert.ok(!season.seasonOpen({ published: false, startsAt: new Date(now - day), endsAt: new Date(+now + day) }, now));
});

test("invites: new accounts only, 30 days, codes", () => {
  const now = new Date();
  assert.ok(invite.canRedeem(new Date(now - 13 * day), now));
  assert.ok(!invite.canRedeem(new Date(now - 15 * day), now));
  assert.equal(invite.daysLeft({ trialEndsAt: new Date(+now + 29.5 * day) }, now), 30);
  assert.ok(!invite.trialActive({ trialEndsAt: new Date(now - 1) }, now));
  assert.equal(invite.normalizeCode(" uau open! "), "UAUOPEN");
  assert.ok(invite.validCode("UAU-OPEN")); assert.ok(!invite.validCode("-UAU"));
  assert.ok(invite.codeOpen({ code: "A", label: "", active: true, maxUses: 2, uses: 1, endsOn: "2027-01-10" }, "2027-01-10"));
  assert.ok(!invite.codeOpen({ code: "A", label: "", active: true, maxUses: 2, uses: 2, endsOn: "" }, "2027-01-10"));
  assert.ok(!invite.codeOpen({ code: "A", label: "", active: true, maxUses: 5, uses: 1, endsOn: "2027-01-09" }, "2027-01-10"));
  assert.ok(invite.rewardReady({ published: true, ownerUid: "u", siteWorks: [1, 2, 3] }, "u"));
  assert.ok(!invite.rewardReady({ published: true, ownerUid: "u", siteWorks: [1, 2] }, "u"));
});
