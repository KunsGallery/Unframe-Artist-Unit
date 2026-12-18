const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

const path = "app/dashboard/calls/call-prep-model.ts";
const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const model = { exports: {} };
new Function("module", "exports", "require", compiled)(model, model.exports, require);
const m = model.exports;
const own = { ownerUid: "artist-a", targetType: "opportunity", title: "오픈콜", targetId: "sample" };
const empty = () => m.readCallPreparation({});

test("deadlines are real dates and D-days change at KST midnight (not UTC)", () => {
  assert.equal(m.normalizeCallDeadline("2028-02-29"), "2028-02-29");
  for (const bad of ["2029-02-29", "2026-04-31", "2026-4-02", "2026-04-01T12:00:00Z", "2026-00-00"]) {
    assert.equal(m.normalizeCallDeadline(bad), "", bad);
  }
  assert.equal(m.calendarDayKst(new Date("2027-12-31T14:59:59Z")), "2027-12-31");
  assert.equal(m.callDeadlineDays("2028-01-01", new Date("2027-12-31T14:59:59Z")), 1);
  assert.equal(m.callDeadlineDays("2028-01-01", new Date("2027-12-31T15:00:00Z")), 0);
  assert.equal(m.callDeadlineDays("2028-01-01", new Date("2028-01-01T15:00:00Z")), -1);
  assert.equal(m.callDeadlineDays(""), null);
});

test("call source is only a non-credentialed HTTP(S) link; optional input stays optional", () => {
  for (const bad of ["javascript:alert(0)", "data:text/html,hi", "//example.com", "https://someone:password@example.com"] ) {
    assert.equal(m.safeCallSource(bad), "", bad);
  }
  assert.equal(m.safeCallSource(" https://example.com/apply?q=spring "), "https://example.com/apply?q=spring");
  assert.deepEqual(m.validateCallFields({ title: "   Open call  ", sourceUrl: "", deadline: "" }), { title: "Open call", sourceUrl: "", deadline: "" });
  assert.throws(() => m.validateCallFields({ title: "   ", sourceUrl: "", deadline: "" }), { code: "title" });
  assert.throws(() => m.validateCallFields({ title: "Call", sourceUrl: "javascript:x", deadline: "" }), { code: "source" });
});

test("reject foreign or non-call favorites and keep explicitly cleared values cleared", () => {
  assert.equal(m.readCallRecord("a", own, "artist-b"), null);
  for (const doc of [{ targetType: "artist" }, { active: false }, { targetType: ["opportunity"] }, { recordType: "notes" }]) {
    assert.equal(m.readCallRecord("a", { ...own, ...doc }, "artist-a"), null);
  }
  assert.equal(m.readCallRecord("x/y", own, "artist-a"), null);
  const imported = { ownerUid: "artist-a", targetType: "opportunity", importedTitle: "Public call", importedSourceUrl: "https://example.com/apply", importedDeadline: "2028-02-29" };
  assert.equal(m.readCallRecord("a", imported, "artist-a").sourceUrl, "https://example.com/apply");
  assert.equal(m.readCallRecord("a", imported, "artist-a").title, "Public call");
  assert.equal(m.readCallRecord("a", imported, "artist-a").deadline, "2028-02-29");
  const cleared = m.readCallRecord("a", { ...imported, title: "개인 이름", sourceUrl: "", callPrep: { deadline: "" } }, "artist-a");
  assert.equal(cleared.deadline, "");
  assert.equal(cleared.sourceUrl, "");
  assert.equal(cleared.title, "개인 이름");
});

test("closes preserve date sort and missing dates are last", () => {
  const calls = [m.readCallRecord("later", { ...own, deadline: "2026-06-01" }, "artist-a"),
    m.readCallRecord("no-date", own, "artist-a"),
    m.readCallRecord("soon", { ...own, callPrep: { deadline: "2026-01-02" } }, "artist-a")];
  assert.deepEqual(m.sortedCallRecords(calls).map(call => call.id), ["soon", "later", "no-date"]);
});

test("checklist add, toggle, remove preserve PDF records and enforce the limit", () => {
  const before = m.appendCallPdfRecord(empty(), m.newCallPdfRecord("p", "Submission.pdf", "16:9", 100));
  const a = m.addCallRequirement(before, " CV  ", "cv");
  const b = m.setCallRequirement(a, "cv", true);
  assert.deepEqual(a.requirements, [{ id: "cv", label: "CV", done: false }]);
  assert.deepEqual(b.requirements, [{ id: "cv", label: "CV", done: true }]);
  assert.equal(m.addCallRequirement(b, "duplicate key", "cv"), b);
  assert.deepEqual(m.removeCallRequirement(b, "cv"), before);
  assert.throws(() => m.addCallRequirement(before, " ", "blank"), { code: "requirement" });
  const max = Array.from({ length: m.MAX_CALL_REQUIREMENTS }, (_, i) => i).reduce((prep, i) => m.addCallRequirement(prep, "Requirement " + i, String(i)), empty());
  assert.throws(() => m.addCallRequirement(max, "Over the limit", "extra"), { code: "requirement_limit" });
});

test("latest and bounded PDF history keep only filename, format, and confirmed timestamp", () => {
  const pdf = (index) => m.newCallPdfRecord("pdf-" + index, "folder\\file/" + index + ".pdf", "16:9", index + 1);
  let prep = { ...empty(), deadline: "2027-02-03" };
  for (let i = 0; i < 14; i++) prep = m.appendCallPdfRecord(prep, pdf(i));
  assert.equal(prep.pdfHistory.length, m.MAX_CALL_PDF_HISTORY);
  assert.equal(prep.pdfHistory[0].id, "pdf-13");
  assert.equal(prep.pdfHistory.at(-1).id, "pdf-2");
  assert.equal(prep.pdfHistory[0].filename, "folder-file-13.pdf");
  assert.equal(m.appendCallPdfRecord(prep, pdf(13)).pdfHistory.length, 12);
  const loaded = m.readCallPreparation({ ...prep, pdfHistory: [{ ...pdf(3), bytes: "do not keep", secretUrl: "https://example.com" }, pdf(13), { ...pdf(12), recordedAt: Infinity }] });
  assert.deepEqual(loaded.pdfHistory, [pdf(13), pdf(3)]);
  assert.equal(loaded.deadline, "2027-02-03");
});
