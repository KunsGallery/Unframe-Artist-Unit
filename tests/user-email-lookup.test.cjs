const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { generateKeyPairSync, createVerify } = require("node:crypto");
const ts = require("typescript");

const path = "app/server/firebase-admin.ts";
const source = readFileSync(path, "utf8");
function loadSource() {
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, require);
  return module.exports;
}

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" });
const envKeys = ["FIREBASE_ADMIN_CLIENT_EMAIL", "FIREBASE_ADMIN_PRIVATE_KEY", "FIREBASE_ADMIN_PROJECT_ID", "FIREBASE_AUTH_EMULATOR_HOST"];

async function withEnv(env, fetchImpl, run) {
  const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const savedFetch = global.fetch;
  for (const key of envKeys) delete process.env[key];
  Object.assign(process.env, env);
  global.fetch = fetchImpl;
  try { return await run(loadSource()); } finally {
    for (const key of envKeys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
    global.fetch = savedFetch;
  }
}

test("the email lookup does not load firebase-admin, which crashes on Netlify", () => {
  assert.doesNotMatch(source, /from\s+["']firebase-admin/);
  assert.doesNotMatch(source, /require\(["']firebase-admin/);
});

test("without service account values the lookup returns null and calls nothing", async () => {
  const calls = [];
  const email = await withEnv({}, async (url) => { calls.push(url); throw new Error("no network"); }, ({ getUserEmail }) => getUserEmail("u1"));
  assert.equal(email, null);
  assert.equal(calls.length, 0);
});

test("a signed service account grant is exchanged and the user's email is looked up", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith("https://oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "at", expires_in: 3600 }), { status: 200 });
    return new Response(JSON.stringify({ users: [{ localId: "u1", email: "artist@example.com" }] }), { status: 200 });
  };
  const email = await withEnv({ FIREBASE_ADMIN_CLIENT_EMAIL: "svc@p.iam.gserviceaccount.com", FIREBASE_ADMIN_PRIVATE_KEY: pem.replace(/\n/g, "\\n"), FIREBASE_ADMIN_PROJECT_ID: "p" }, fetchImpl, ({ getUserEmail }) => getUserEmail("u1"));
  assert.equal(email, "artist@example.com");
  assert.equal(calls.length, 2);

  const grant = new URLSearchParams(calls[0].init.body);
  assert.equal(grant.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
  const [header, payload, signature] = grant.get("assertion").split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  assert.equal(claims.iss, "svc@p.iam.gserviceaccount.com");
  assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${header}.${payload}`);
  assert.ok(verifier.verify(publicKey, Buffer.from(signature, "base64url")));

  assert.equal(calls[1].url, "https://identitytoolkit.googleapis.com/v1/projects/p/accounts:lookup");
  assert.equal(calls[1].init.headers.authorization, "Bearer at");
  assert.deepEqual(JSON.parse(calls[1].init.body), { localId: ["u1"] });
});

test("a failed lookup returns null instead of throwing", async () => {
  const fetchImpl = async () => new Response("nope", { status: 403 });
  const email = await withEnv({ FIREBASE_ADMIN_CLIENT_EMAIL: "svc@p.iam.gserviceaccount.com", FIREBASE_ADMIN_PRIVATE_KEY: pem }, fetchImpl, ({ getUserEmail }) => getUserEmail("u1"));
  assert.equal(email, null);
});

test("a malformed private key returns null instead of throwing", async () => {
  const email = await withEnv({ FIREBASE_ADMIN_CLIENT_EMAIL: "svc@p.iam.gserviceaccount.com", FIREBASE_ADMIN_PRIVATE_KEY: "not a key" }, async () => { throw new Error("should not fetch"); }, ({ getUserEmail }) => getUserEmail("u1"));
  assert.equal(email, null);
});
