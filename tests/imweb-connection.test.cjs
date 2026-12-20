const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, (name) => name === "./public-firestore" ? { documentsUrl: () => null } : require(name));
  return module.exports;
}
const imweb = loadSource("app/server/imweb.ts");
const { handleImweb } = loadSource("app/server/imweb-connection-handler.ts");
const { readCallback, imwebCookie } = loadSource("app/server/imweb-cookies.ts");

const siteCode = "S2025012450f7813d2ddau";
const pending = { state: `${siteCode}.abc`, code: "code" };
const config = { clientId: "id", clientSecret: "top-secret", redirectUri: "https://uau.unframe.kr/api/imweb/callback" };

function deps(overrides = {}, saved = null) {
  const calls = [];
  const box = { saved };
  const note = (name, value) => async (...args) => { calls.push([name, ...args]); return value; };
  return { calls, box, value: {
    ...imweb, config, now: () => 1_000_000_000, newState: () => "abc",
    verifyToken: async () => ({ uid: "boss" }), readAdmin: async () => ({ active: true, role: "super_admin" }),
    exchangeCode: note("exchange", { accessToken: "a1", refreshToken: "r1" }), refreshTokens: note("refresh", { accessToken: "a2", refreshToken: "r2" }),
    completeIntegration: note("complete"), cancelIntegration: note("cancel"), readSite: note("site", { siteCode, name: "UNFRAME" }),
    readConnection: async () => box.saved, saveConnection: async (_, item) => { calls.push(["save", item.status]); box.saved = item; }, deleteConnection: async () => { calls.push(["delete"]); box.saved = null; },
    ...overrides,
  } };
}
const stored = (extra = {}) => ({ siteCode, status: "linked", siteName: "UNFRAME", sealed: imweb.sealTokens({ accessToken: "a1", refreshToken: "r1" }, config.clientSecret), tokenAt: 1_000_000_000, linkedBy: "boss", ...extra });
const names = (calls) => calls.map((item) => item[0]);

test("only an active super admin gets in", async () => {
  assert.equal((await handleImweb(undefined, { action: "status" }, {}, deps().value)).status, 401);
  for (const admin of [null, { active: true, role: "editor" }, { active: false, role: "super_admin" }]) {
    const { value, calls } = deps({ readAdmin: async () => admin });
    assert.equal((await handleImweb("t", { action: "finish" }, pending, value)).status, 403);
    assert.deepEqual(calls, []);
  }
});

test("missing Netlify values are named", async () => {
  const result = await handleImweb("t", { action: "status" }, {}, deps({ config: { redirectUri: "x" } }).value);
  assert.deepEqual(result.body.missing, ["IMWEB_CLIENT_ID", "IMWEB_CLIENT_SECRET"]);
});

test("start builds the Imweb consent address and rejects odd site codes", async () => {
  const result = await handleImweb("t", { action: "start", siteCode }, {}, deps().value);
  const url = new URL(result.body.url);
  assert.equal(url.origin + url.pathname, "https://openapi.imweb.me/oauth2/authorize");
  assert.deepEqual(Object.fromEntries(url.searchParams), { responseType: "code", clientId: "id", redirectUri: config.redirectUri, scope: "site-info:write product:write", state: result.state, siteCode });
  assert.equal((await handleImweb("t", { action: "start", siteCode: "x&y" }, {}, deps().value)).status, 400);
});

test("finish saves before completing and never returns tokens", async () => {
  const { value, calls, box } = deps();
  const result = await handleImweb("t", { action: "finish" }, pending, value);
  assert.deepEqual(names(calls), ["exchange", "save", "complete", "site", "save"]);
  assert.deepEqual(result, { status: 200, body: { connection: { siteCode, siteName: "UNFRAME", status: "linked" } }, clear: true });
  assert.ok(!JSON.stringify(box.saved).includes("a1"));
  assert.equal((await handleImweb("t", { action: "finish" }, {}, value)).body.error, "expired");
});

test("a failed completion can be retried with check", async () => {
  const { value, box } = deps({ completeIntegration: async () => { throw new imweb.ImwebError(500, "10000", "down"); } });
  assert.equal((await handleImweb("t", { action: "finish" }, pending, value)).status, 502);
  assert.equal(box.saved.status, "linking");
  value.completeIntegration = async () => { throw new imweb.ImwebError(404, "30128", "already"); };
  assert.equal((await handleImweb("t", { action: "check" }, {}, value)).body.connection.status, "linked");
});

test("old tokens are renewed and saved; a dead one asks to reconnect", async () => {
  const { value, calls, box } = deps({}, stored({ tokenAt: 0 }));
  value.now = () => 3 * 60 * 60 * 1000;
  await handleImweb("t", { action: "check" }, {}, value);
  assert.equal(calls[0][2], "r1");
  assert.deepEqual(imweb.openTokens(box.saved.sealed, config.clientSecret), { accessToken: "a2", refreshToken: "r2" });
  const dead = deps({ now: () => 9e12, refreshTokens: async () => { throw new imweb.ImwebError(401, "30102", "expired"); } }, stored());
  assert.equal((await handleImweb("t", { action: "check" }, {}, dead.value)).body.error, "relink");
  assert.equal((await handleImweb("t", { action: "check" }, {}, deps({}, stored({ sealed: "broken" })).value)).body.error, "relink");
});

test("unlink keeps our record when Imweb refuses", async () => {
  const ok = deps({}, stored());
  assert.deepEqual((await handleImweb("t", { action: "unlink" }, {}, ok.value)).body, { connection: null });
  assert.deepEqual(names(ok.calls), ["cancel", "delete"]);
  const refused = deps({ cancelIntegration: async () => { throw new imweb.ImwebError(500, "10000", "down"); } }, stored());
  assert.equal((await handleImweb("t", { action: "unlink" }, {}, refused.value)).status, 502);
  assert.ok(refused.box.saved);
});

test("the callback needs the matching state and cookies stay server-only", () => {
  assert.deepEqual(readCallback({ code: "c", state: "s" }, "s"), { ok: true, code: "c" });
  assert.equal(readCallback({ code: "c", state: "s" }, "other").reason, "state");
  assert.equal(readCallback({ code: "c" }, undefined).reason, "state");
  assert.equal(readCallback({ state: "s", errorCode: "30099" }, "s").reason, "denied");
  assert.match(imwebCookie("code", "c"), /HttpOnly; Secure; SameSite=Lax$/);
});

test("token requests follow the documented form and errors carry no secret", async () => {
  const original = globalThis.fetch;
  try {
    let seen;
    globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ statusCode: 200, data: { accessToken: "a", refreshToken: "r" } })); };
    await imweb.exchangeCode(config, "c");
    assert.equal(seen.init.headers["content-type"], "application/x-www-form-urlencoded");
    assert.equal(new URLSearchParams(seen.init.body).get("grantType"), "authorization_code");
    globalThis.fetch = async () => new Response(JSON.stringify({ statusCode: 400, errorCode: 30124, message: "bad code" }), { status: 400 });
    await assert.rejects(imweb.exchangeCode(config, "c"), (error) => error.code === "30124" && !error.message.includes("top-secret"));
  } finally { globalThis.fetch = original; }
});
