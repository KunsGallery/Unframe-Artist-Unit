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
const { mailTestScenarios } = loadSource("app/mail-test-scenarios.ts");
const { inquiryPurposes } = loadSource("app/inquiry-purposes.ts");
const { buildArtistMail, buildTeamMail, buildRequesterMail, buildRoleRequestMail } = loadSource("app/server/inquiry-email.ts");

const from = "no-reply@uau.unframe.kr";
const to = "support@unframe.kr";

function deps(overrides = {}) {
  const sent = [];
  const value = {
    verifyToken: async () => ({ uid: "admin-uid" }),
    readAdmin: async () => ({ active: true, role: "support" }),
    send: async (mail) => { sent.push(mail); return true; },
    readNowShowing: async () => null,
    buildArtistMail, buildTeamMail, buildRequesterMail, buildRoleRequestMail, scenarios: mailTestScenarios, purposes: inquiryPurposes,
    config: { from, to, siteUrl: "https://uau.unframe.kr", hasApiKey: true },
    ...overrides,
  };
  return { value, sent };
}

test("every scenario sends one labelled mail, only to the team address", async () => {
  for (const { id } of mailTestScenarios) {
    const { value, sent } = deps();
    assert.deepEqual(await handleMailTest("t", { scenario: id }, value), { status: 200, body: { ok: true, to } });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].from, from);
    assert.deepEqual(sent[0].to, [to]);
    assert.ok([undefined, to].includes(sent[0].reply_to));
    assert.match(sent[0].subject, /^\[테스트\] \[u\.a\.u\] /);
  }
});

test("scenarios use the real templates", async () => {
  const subject = async (scenario) => { const { value, sent } = deps(); await handleMailTest("t", { scenario }, value); return sent[0].subject; };
  assert.match(await subject("work-team"), /새 문의 — 테스트 작품$/);
  assert.match(await subject("contact-team"), /새 문의 — 전시·기획 제안$/);
  assert.match(await subject("work-artist"), /새 문의가 도착했습니다 — 테스트 작품$/);
  assert.match(await subject("work-receipt"), /문의가 전달되었습니다$/);
  assert.match(await subject("contact-receipt"), /문의가 전달되었습니다$/);
  assert.match(await subject("role-team"), /역할 변경 문의 — 테스트 회원 \(아티스트 → 갤러리 \/ 프로젝트 스페이스\)$/);
});

test("the caller cannot choose the recipient", async () => {
  const { value, sent } = deps();
  await handleMailTest("t", { scenario: "work-receipt", to: "x@y.com", requesterEmail: "x@y.com" }, value);
  assert.deepEqual(sent[0].to, [to]);
});

test("signed-out and invalid sessions are rejected", async () => {
  const { value, sent } = deps({ verifyToken: async () => { throw new Error("bad"); } });
  assert.equal((await handleMailTest(undefined, { scenario: "work-team" }, value)).status, 401);
  assert.equal((await handleMailTest("t", { scenario: "work-team" }, value)).status, 401);
  assert.equal(sent.length, 0);
});

test("only active administrators can send", async () => {
  for (const admin of [null, { active: false, role: "super_admin" }, { active: true }, { active: true, role: "artist" }, { active: "true", role: "support" }]) {
    const { value, sent } = deps({ readAdmin: async () => admin });
    assert.equal((await handleMailTest("t", { scenario: "work-team" }, value)).status, 403);
    assert.equal(sent.length, 0);
  }
});

test("unknown scenarios are rejected", async () => {
  const { value, sent } = deps();
  for (const body of [null, {}, { scenario: "nope" }, { scenario: 1 }]) assert.equal((await handleMailTest("t", body, value)).status, 400);
  assert.equal(sent.length, 0);
});

test("missing settings are named", async () => {
  const { value, sent } = deps({ config: { siteUrl: "https://uau.unframe.kr", hasApiKey: false } });
  const result = await handleMailTest("t", { scenario: "work-team" }, value);
  assert.equal(result.status, 503);
  assert.deepEqual(result.body.missing, ["RESEND_API_KEY", "INQUIRY_EMAIL_FROM", "INQUIRY_COPY_EMAIL"]);
  assert.equal(sent.length, 0);
});

test("a delivery failure is reported, not hidden", async () => {
  const { value } = deps({ send: async () => { throw new Error("Resend responded with 403."); } });
  assert.deepEqual(await handleMailTest("t", { scenario: "work-team" }, value), { status: 502, body: { error: "Resend responded with 403." } });
  const off = deps({ send: async () => false });
  assert.equal((await handleMailTest("t", { scenario: "work-team" }, off.value)).status, 502);
});
