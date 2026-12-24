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
const invite = load("app/invites/model.ts");
const day = 86400000;

test("invites: new accounts only, 30 days, codes, one entry per friend", () => {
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
  assert.equal(invite.referralEntryId("a", "b"), "referral_a_b");
});

test("the site and the rules agree on the referral numbers", () => {
  const rules = readFileSync("firestore.rules", "utf8");
  assert.match(rules, new RegExp(`entry\\.delta == ${invite.inviteRules.referralOrbs}\\b`));
  assert.match(rules, new RegExp(`count <= ${invite.inviteRules.referralCap}\\b`));
  assert.match(rules, new RegExp(`duration\\.value\\(${invite.inviteRules.trialDays}, 'd'\\)`));
  assert.match(rules, new RegExp(`duration\\.value\\(${invite.inviteRules.newAccountDays}, 'd'\\)`));
  assert.match(rules, new RegExp(`size\\(\\) >= ${invite.inviteRules.requiredWorks}\\b`));
});

test("the spotlight takes invited accounts only while their pass is open", () => {
  const order = load("app/artist-order.ts");
  const spot = (() => {
    const source = ts.transpileModule(readFileSync("app/member-spotlight.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const mod = { exports: {} };
    new Function("module", "exports", "require", source)(mod, mod.exports, id => id === "./artist-order" ? order : id === "./membership-seal" ? load("app/membership-seal.ts") : require(id));
    return mod.exports;
  })();
  const page = (slug, ownerUid) => ({ slug, ownerUid, published: true, siteWorks: [{ id: "w", title: "t", imageUrl: "x" }] });
  assert.equal(spot.pickSpotlight([page("a", "ua")], "seed").length, 0);
  assert.equal(spot.pickSpotlight([page("a", "ua")], "seed", new Date(), 4, new Set(["ua"])).length, 1);
});
