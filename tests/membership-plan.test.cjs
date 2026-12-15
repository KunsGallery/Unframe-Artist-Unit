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
  assert.equal(byId.member.yearly, 59000);
  assert.equal(byId.founding.yearly, 35000);
});

test("the daily price is the yearly price over 365 days, rounded", () => {
  assert.equal(plan.dailyWon(59000), 162);
  assert.equal(plan.dailyWon(35000), 96);
  assert.equal(plan.dailyWon(0), 0);
  assert.ok(plan.dailyWon(byId.founding.yearly) < 100);
});

test("daily price reads as about ₩N a day", () => {
  assert.equal(plan.formatDaily(59000, "ko"), "약 162원");
  assert.equal(plan.formatDaily(35000, "en"), "₩96");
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
