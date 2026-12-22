const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, require);
  return module.exports;
}
const { sealAddress, openAddress } = loadSource("app/server/inquiry-address.ts");
const { handleInquiryAddress } = loadSource("app/server/inquiry-address-handler.ts");
const { handleAccountClosure } = loadSource("app/server/account-closure-handler.ts");
const { buildAccountClosureMail } = loadSource("app/server/inquiry-email.ts");
const { signupHref, onboardingDestination } = loadSource("app/login/login-destination.ts");
const { legalPublished, terms, privacy } = loadSource("app/legal/legal-content.ts");

test("a sealed address opens only for its account and key", () => {
  const sealed = sealAddress("a@x.com", "u1", "key");
  assert.doesNotMatch(sealed, /a@x/);
  assert.notEqual(sealed, sealAddress("a@x.com", "u1", "key"));
  assert.equal(openAddress(sealed, "u1", "key"), "a@x.com");
  for (const bad of [openAddress(sealed, "u2", "key"), openAddress(sealed, "u1", "other"), openAddress(sealed, "u1", undefined), openAddress(`${sealed.slice(0, -3)}AAA`, "u1", "key"), openAddress("v1.", "u1", "key"), openAddress(null, "u1", "key")]) assert.equal(bad, null);
});

function addressDeps(overrides = {}) {
  const writes = [];
  return { writes, value: {
    verifyToken: async () => ({ uid: "u1", email: "a@x.com", emailVerified: true }),
    readRecord: async (_token, name) => name === "users" ? { publicSlug: "me" } : { ownerUid: "u1" },
    writeAddress: async (_token, slug, sealed) => { writes.push([slug, sealed]); },
    open: (sealed, uid) => openAddress(sealed, uid, "key"), seal: (email, uid) => sealAddress(email, uid, "key"), configured: true, ...overrides,
  } };
}
test("the inquiry address is written once, for verified owners of a page", async () => {
  const first = addressDeps();
  assert.equal((await handleInquiryAddress("t", first.value)).body.state, "ready");
  assert.equal(first.writes[0][0], "me");
  const again = addressDeps({ readRecord: async (_t, name) => name === "users" ? { publicSlug: "me" } : { ownerUid: "u1", inquiryMail: first.writes[0][1] } });
  assert.equal((await handleInquiryAddress("t", again.value)).body.state, "ready");
  assert.equal(again.writes.length, 0);
  for (const [overrides, state] of [
    [{ verifyToken: async () => ({ uid: "u1", email: "a@x.com", emailVerified: false }) }, "unverified"],
    [{ readRecord: async (_t, name) => name === "users" ? { publicSlug: "me" } : { ownerUid: "someone" } }, "unpublished"],
    [{ configured: false }, "off"],
  ]) { const { value, writes } = addressDeps(overrides); assert.equal((await handleInquiryAddress("t", value)).body.state, state); assert.equal(writes.length, 0); }
  assert.equal((await handleInquiryAddress(undefined, first.value)).status, 401);
});

test("closing needs a fresh sign-in and a delivered notice", async () => {
  const sent = [];
  const deps = { verifyToken: async () => ({ uid: "u1", email: "a@x.com", authTime: 1000 }), readUser: async () => ({ artistName: "<b>한지우", publicSlug: "han" }), send: async (mail) => { sent.push(mail); return true; }, buildMail: buildAccountClosureMail, now: () => 1_060_000, config: { from: "f@x.com", to: "team@x.com", hasApiKey: true } };
  assert.deepEqual(await handleAccountClosure("t", deps), { status: 200, body: { ok: true } });
  assert.deepEqual(sent[0].to, ["team@x.com"]);
  assert.doesNotMatch(sent[0].html, /<b>한지우/);
  assert.equal((await handleAccountClosure("t", { ...deps, now: () => 9_000_000 })).body.error, "recent_login");
  assert.equal((await handleAccountClosure("t", { ...deps, send: async () => false })).status, 503);
  assert.equal((await handleAccountClosure("t", { ...deps, config: {} })).status, 503);
  assert.equal(sent.length, 1);
});

test("a chosen role is carried into sign-up, and unknown values are dropped", () => {
  assert.equal(signupHref("artist", "portfolio"), "/login?mode=signup&role=artist&intent=portfolio");
  assert.equal(onboardingDestination("portfolio", "artist"), "/onboarding?intent=portfolio&role=artist");
  assert.equal(onboardingDestination("//evil", "super_admin"), "/onboarding");
});

test("legal texts cannot be published with blanks left to confirm", () => {
  if (legalPublished) assert.doesNotMatch(JSON.stringify([terms, privacy]), /확인 필요/);
});
