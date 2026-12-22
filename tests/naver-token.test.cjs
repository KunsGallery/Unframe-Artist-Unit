const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const compiled = ts.transpileModule(readFileSync("app/server/naver-token.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
new Function("module", "exports", "require", compiled)(loaded, loaded.exports, require);
const { exchangeNaverCode } = loaded.exports;
const input = { code: "c", state: "p.s", verifier: "v" };
const answers = (data, seen = []) => async (url, init) => { seen.push([url, new URLSearchParams(init.body)]); return { json: async () => data }; };

test("only Naver's ID token is passed on", async () => {
  const seen = [];
  const result = await exchangeNaverCode(input, "https://uau.unframe.kr", "id", answers({ id_token: "signed", access_token: "private", refresh_token: "private" }, seen));
  assert.deepEqual(result, { status: 200, body: { idToken: "signed" } });
  assert.equal(seen[0][0], "https://nid.naver.com/oauth2/token");
  assert.equal(seen[0][1].get("code_verifier"), "v");
  assert.equal(seen[0][1].get("redirect_uri"), "https://uau.unframe.kr/login/naver");
  assert.equal(seen[0][1].has("client_secret"), false);
});
test("a refusal keeps its reason", async () => {
  assert.deepEqual(await exchangeNaverCode(input, "https://uau.unframe.kr", "id", answers({ error: "invalid_client" })), { status: 502, body: { error: "invalid_client" } });
});
test("incomplete requests never reach Naver", async () => {
  const never = async () => assert.fail("called");
  for (const [value, origin] of [[null, "https://a.kr"], [{ ...input, verifier: "" }, "https://a.kr"], [{ ...input, code: { a: 1 } }, "https://a.kr"], [input, ""]]) assert.equal((await exchangeNaverCode(value, origin, "id", never)).status, 400);
});
