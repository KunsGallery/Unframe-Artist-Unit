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
const plan = loadSource("app/membership-plan.ts");
const byId = Object.fromEntries(plan.membershipPlans.map((item) => [item.id, item]));

test("yearly prices stay as set", () => {
  assert.equal(byId.verified.yearly, 0);
  assert.equal(byId.member.yearly, 69000);
  assert.equal(byId.founding.yearly, 49000);
  assert.equal(plan.foundingSeats, 50);
  assert.equal(plan.monthlyWon, 6900);
});

test("the founding note states the real yearly saving", () => {
  const saving = (byId.member.yearly - byId.founding.yearly).toLocaleString("en-US");
  assert.ok(byId.founding.note.ko.includes(`${saving}원`), byId.founding.note.ko);
  assert.ok(byId.founding.note.en.includes(`₩${saving}`), byId.founding.note.en);
  assert.ok(byId.founding.note.ko.includes(`${plan.foundingSeats}명`));
});

test("the daily price is the yearly price over 365 days, rounded", () => {
  assert.equal(plan.dailyWon(69000), 189);
  assert.equal(plan.dailyWon(49000), 134);
  assert.equal(plan.dailyWon(0), 0);
  assert.ok(plan.dailyWon(byId.founding.yearly) < plan.dailyWon(byId.member.yearly));
});

test("daily price reads as about ₩N a day", () => {
  assert.equal(plan.formatDaily(69000, "ko"), "약 189원");
  assert.equal(plan.formatDaily(49000, "en"), "₩134");
});

test("each paid plan lists what is in its daily price, with unbuilt items marked coming", () => {
  for (const id of ["member", "founding"]) {
    const items = plan.dailyIncludes(id);
    assert.ok(items.some((item) => item.ready), `${id} has live benefits`);
    assert.ok(items.some((item) => !item.ready), `${id} shows coming benefits`);
    assert.ok(items.some((item) => /CV/.test(item.en) && item.ready), `${id} includes the CV font and footer option`);
  }
  // Only founding members get the year-end Recap listing.
  assert.ok(plan.dailyIncludes("founding").some((item) => /Recap/.test(item.en)));
  assert.ok(!plan.dailyIncludes("member").some((item) => /Recap/.test(item.en)));
  // Statistics, the PDF and alerts are not built yet.
  for (const row of plan.benefitRows) if (/statistics|Portfolio PDF|Early alerts|Recap/.test(row.en)) assert.equal(row.ready, false, row.en);
});
