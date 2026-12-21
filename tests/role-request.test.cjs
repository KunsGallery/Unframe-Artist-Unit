const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function loadSource(path) {
  const module = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", source)(module, module.exports, require);
  return module.exports;
}
const { handleRoleRequest } = loadSource("app/server/role-request-handler.ts");
const { buildRoleRequestMail } = loadSource("app/server/inquiry-email.ts");

const now = Date.parse("2026-12-21T10:00:00Z");
function deps(user, overrides = {}) {
  const sent = [];
  return { sent, value: {
    verifyToken: async () => ({ uid: "u1" }),
    readUser: async () => user,
    send: async (mail) => { sent.push(mail); return true; },
    buildMail: buildRoleRequestMail,
    roleName: (value) => ({ artist: "아티스트", gallery: "갤러리 / 프로젝트 스페이스" })[value] || String(value),
    now: () => now,
    config: { from: "no-reply@uau.unframe.kr", to: "support@unframe.kr", siteUrl: "https://uau.unframe.kr", hasApiKey: true },
    ...overrides,
  } };
}
const asked = { displayName: "한지우 <b>", email: "jiwoo@example.com", accountType: "artist", requestedAccountType: "gallery", roleRequestNote: "올해 갤러리를 열었어요.\n<script>", roleRequestedAt: new Date(now - 60_000).toISOString() };

test("a fresh role question sends one notice to the team, safely written", async () => {
  const { value, sent } = deps(asked);
  assert.deepEqual(await handleRoleRequest("t", value), { status: 200, body: { ok: true, mailed: true } });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["support@unframe.kr"]);
  assert.equal(sent[0].reply_to, "jiwoo@example.com");
  assert.match(sent[0].subject, /역할 변경 문의 — 한지우 <b> \(아티스트 → 갤러리 \/ 프로젝트 스페이스\)$/);
  assert.doesNotMatch(sent[0].html, /<script>|한지우 <b>/);
  assert.match(sent[0].html, /\/admin\/access/);
});

test("nothing is mailed without a fresh, complete question or a valid session", async () => {
  for (const user of [null, { ...asked, requestedAccountType: undefined }, { ...asked, roleRequestNote: " " }, { ...asked, roleRequestedAt: new Date(now - 11 * 60_000).toISOString() }, { ...asked, roleRequestedAt: undefined }]) {
    const { value, sent } = deps(user);
    assert.notEqual((await handleRoleRequest("t", value)).status, 200);
    assert.equal(sent.length, 0);
  }
  const { value, sent } = deps(asked, { verifyToken: async () => { throw new Error("bad"); } });
  assert.equal((await handleRoleRequest("t", value)).status, 401);
  assert.equal((await handleRoleRequest(undefined, deps(asked).value)).status, 401);
  assert.equal(sent.length, 0);
});

test("without mail settings the question still stands and nothing is sent", async () => {
  const { value, sent } = deps(asked, { config: { siteUrl: "https://uau.unframe.kr", hasApiKey: false } });
  assert.deepEqual(await handleRoleRequest("t", value), { status: 200, body: { ok: true, mailed: false } });
  assert.equal(sent.length, 0);
});
