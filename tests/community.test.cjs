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
const seal = loadSource("app/membership-seal.ts");
const model = loadSource("app/community/community-model.ts", { "../membership-seal": seal });
const now = new Date("2026-12-16T03:00:00Z");

test("only artist accounts can open the community", () => {
  assert.equal(model.canReadCommunity({ accountType: "artist" }), true);
  for (const accountType of ["gallery", "curator", "collector", "director", "institution", undefined]) {
    assert.equal(model.canReadCommunity({ accountType }), false, accountType);
  }
  assert.equal(model.canReadCommunity(null), false);
  assert.equal(model.canReadCommunity({ accountType: "gallery" }, true), true);
});

test("writing waits for the crew review", () => {
  assert.equal(model.canWriteCommunity({ accountType: "artist", verificationStatus: "approved" }), true);
  assert.equal(model.canWriteCommunity({ accountType: "artist", verificationStatus: "pending" }), false);
  assert.equal(model.canWriteCommunity({ accountType: "artist" }), false);
  assert.equal(model.canWriteCommunity({ accountType: "gallery", verificationStatus: "approved" }), false);
  assert.equal(model.canPostOnBoard("notice", { accountType: "artist", verificationStatus: "approved" }), false);
  assert.equal(model.canPostOnBoard("notice", null, true), true);
});

test("post drafts are trimmed and polls need two to four distinct options", () => {
  assert.deepEqual(model.normalizePostDraft({ board: "note", title: "  Hello ", body: " Body " }), { board: "note", title: "Hello", body: "Body" });
  assert.deepEqual(model.normalizePostDraft({ board: "poll", title: "Which", body: "Pick", pollOptions: ["A", " B ", ""] }).pollOptions, ["A", "B"]);
  assert.throws(() => model.normalizePostDraft({ board: "poll", title: "Which", body: "Pick", pollOptions: ["A"] }));
  assert.throws(() => model.normalizePostDraft({ board: "poll", title: "Which", body: "Pick", pollOptions: ["A", "A"] }));
  assert.throws(() => model.normalizePostDraft({ board: "poll", title: "Which", body: "Pick", pollOptions: ["A", "B", "C", "D", "E"] }));
  assert.throws(() => model.normalizePostDraft({ board: "market", title: "x", body: "y" }));
  assert.throws(() => model.normalizePostDraft({ board: "note", title: " ", body: "y" }));
  assert.throws(() => model.normalizePostDraft({ board: "note", title: "x".repeat(121), body: "y" }));
});

test("one mark beside a name: crest for paid members, u.a.u logo for reviewed free artists", () => {
  assert.equal(model.nameMark({ membership: { tier: "founding" }, verificationStatus: "approved" }, now), "founding");
  assert.equal(model.nameMark({ membership: { tier: "member", expiresAt: "2027-01-01" } }, now), "member");
  assert.equal(model.nameMark({ membership: { tier: "member", expiresAt: "2026-12-01" }, verificationStatus: "approved" }, now), "crew");
  assert.equal(model.nameMark({ verificationStatus: "approved" }, now), "crew");
  assert.equal(model.nameMark({ verificationStatus: "pending" }, now), null);
  assert.equal(model.nameMark(null, now), null);
});

test("the third report hides an item", () => {
  assert.deepEqual(model.afterReport(0, false), { reportCount: 1, hidden: false });
  assert.deepEqual(model.afterReport(2, false), { reportCount: 3, hidden: true });
  assert.deepEqual(model.afterReport(5, true), { reportCount: 6, hidden: true });
});

test("votes are tallied per option and stray values are ignored", () => {
  assert.deepEqual(model.tallyVotes(3, [{ option: 0 }, { option: 2 }, { option: 2 }, { option: 7 }, { option: -1 }]), [1, 0, 2]);
  assert.equal(model.voteId("post", "uid"), "post_uid");
});

test("team notices are stored as UNFRAME and shown as U.A.U", () => {
  assert.equal(model.teamAuthorName, "UNFRAME");
  assert.equal(model.teamAuthorLabel, "U.A.U");
  assert.equal(model.isTeamAuthor("UNFRAME", ""), true);
  assert.equal(model.isTeamAuthor("UNFRAME", "unframe-artist"), false);
  assert.equal(model.isTeamAuthor("Jaewoo Kim", ""), false);
  assert.equal(model.canPostOnBoard("notice", { accountType: "artist" }, true), true);
});
