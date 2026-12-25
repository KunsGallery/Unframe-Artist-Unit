const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path, deps = {}) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, (name) => deps[name] ?? require(name));
  return module.exports;
}
const base = "https://firestore.googleapis.com/v1/projects/unframe-uau/databases/(default)/documents";
const model = loadSource("app/orb-payout/model.ts");
const publicFirestore = { documentsUrl: () => base, decode: ({ mapValue }) => Object.fromEntries(Object.entries(mapValue.fields || {}).map(([key, value]) => [key, Object.values(value)[0]])) };
const records = loadSource("app/server/user-firestore.ts", { "./public-firestore": publicFirestore });
const inviteModel = loadSource("app/invites/model.ts");
const payout = loadSource("app/server/orb-payout.ts", { "../orb-payout/model": model, "../invites/model": inviteModel, "./public-firestore": publicFirestore, "./user-firestore": records });

// A small stand-in for Google's two services, with the refusals the rules would give.
function world({ account = true, registered = true, rulesLive = true, paid = false, loseAnswer = false } = {}) {
  const state = { account, registered: registered ? "payer" : "", paid, commits: [], logins: [] };
  const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
  const login = () => reply(200, { idToken: "payer-token", localId: "payer" });
  global.fetch = async (url, init = {}) => {
    const token = init.headers?.authorization;
    if (url.includes("accounts:")) {
      const body = JSON.parse(init.body);
      state.logins.push(body);
      if (url.includes(":signUp")) { state.account = true; return login(); }
      return state.account ? login() : reply(400, { error: { message: "INVALID_LOGIN_CREDENTIALS" } });
    }
    if (url.includes("/private_integrations/orb_payout")) {
      if (init.method === "DELETE") { state.registered = ""; return reply(200); }
      if (token === "Bearer payer-token") return rulesLive && state.registered ? reply(200, { fields: { uid: { stringValue: state.registered } } }) : reply(403);
      if (token !== "Bearer super") return reply(403);
      return state.registered ? reply(200, { fields: { uid: { stringValue: state.registered } } }) : reply(404);
    }
    if (url.includes("/credit_ledger/")) return state.paid ? reply(200, { fields: {} }) : reply(403);
    if (url.endsWith(":commit")) {
      const { writes } = JSON.parse(init.body);
      if (token === "Bearer super") { state.registered = writes[0].update.fields.uid.stringValue; return reply(200); }
      state.commits.push(writes);
      if (!rulesLive || !state.registered || state.paid) return reply(403);
      state.paid = true;
      if (loseAnswer) throw new Error("timeout");
      return reply(200);
    }
    throw new Error(`unexpected ${url}`);
  };
  return state;
}
const withEnv = async (work) => {
  const { fetch } = global, { error } = console;
  const logged = [];
  console.error = (...parts) => logged.push(parts.join(" "));
  process.env.IMWEB_CLIENT_SECRET = "example-secret"; process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "example-key";
  try { await work(logged); } finally { global.fetch = fetch; console.error = error; delete process.env.IMWEB_CLIENT_SECRET; delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY; }
};

test("the site and the rules pay the same amounts", () => {
  const [, table] = readFileSync("firestore.rules", "utf8").match(/function payoutAmounts\(\) \{\s*return \{([^}]*)\}/);
  assert.deepEqual(Object.fromEntries(table.split(",").map((pair) => pair.split(":")).map(([key, value]) => [key.trim().replace(/'/g, ""), Number(value)])), { ...model.payoutAmounts });
});

test("the payout login needs the server secret and changes with it", () => {
  assert.equal(payout.payoutLogin(undefined), null);
  const [one, same, other] = ["a", "a", "b"].map(payout.payoutLogin);
  assert.deepEqual(one, same);
  assert.notEqual(one.email, other.email);
  assert.notEqual(one.password, other.password);
  assert.ok(!one.email.includes(one.password.slice(4, 20)));
});

test("an artist is paid once, with the balance and its entry in one commit", () => withEnv(async () => {
  const state = world();
  assert.equal(await payout.payOrbs("artist", "u1", "join_import"), "paid");
  const [wallet, entry] = state.commits[0];
  assert.match(wallet.update.name, /^projects\/unframe-uau\/.*\/credit_wallets\/u1$/);
  assert.deepEqual(wallet.updateMask.fieldPaths, ["lastEntry"]);
  assert.deepEqual(wallet.updateTransforms[0], { fieldPath: "balance", increment: { integerValue: "3" } });
  assert.match(entry.update.name, /\/credit_ledger\/join_import_u1$/);
  assert.deepEqual(entry.currentDocument, { exists: false });
  assert.equal(await payout.payOrbs("artist", "u1", "join_import"), "already");
  assert.equal(state.commits.length, 1);
}));

test("nothing is promised when it can't be paid, and no secret reaches the log", () => withEnv(async (logged) => {
  for (const broken of [{ account: false }, { registered: false }, { rulesLive: false }]) {
    world(broken);
    assert.equal(await payout.payOrbs("artist", "u1", "join_import"), "waiting");
  }
  const { email, password } = payout.payoutLogin("example-secret");
  assert.ok(logged.length && logged.every((line) => !line.includes(password) && !line.includes(email)));
  delete process.env.IMWEB_CLIENT_SECRET;
  world();
  assert.equal(await payout.payOrbs("artist", "u1", "join_import"), "waiting");
}));

test("a lost answer still counts as paid", () => withEnv(async () => {
  world({ loseAnswer: true });
  assert.equal(await payout.payOrbs("artist", "u1", "join_import"), "paid");
}));

test("switching on makes the account once and says when the rules are missing", () => withEnv(async () => {
  let state = world({ account: false, registered: false });
  assert.equal(await payout.payoutState("super"), "off");
  assert.equal(await payout.startPayout("super"), "on");
  assert.equal(await payout.stopPayout("super"), "off");
  assert.equal(await payout.startPayout("super"), "on");
  world();
  process.env.IMWEB_CLIENT_SECRET = "";
  assert.equal(await payout.payoutState("super"), "unavailable");
  process.env.IMWEB_CLIENT_SECRET = "example-secret";
  world({ account: false });
  assert.equal(await payout.payoutState("super"), "old", "a changed secret never reads as off");
  world({ account: false, registered: false, rulesLive: false });
  assert.equal(await payout.startPayout("super"), "rules");
  state = world({ account: false, registered: false });
  await assert.rejects(payout.startPayout("artist"));
  assert.equal(state.logins.length, 0, "no account is made for someone who isn't a super admin");
}));

// ---- Friend invites ----
function referralWorld({ invite = { via: "referral", referrerUid: "ref", rewarded: false }, works = 3, count = 0, registered = true } = {}) {
  const state = { commits: [], invite: invite && { ...invite } };
  const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
  const fields = (data) => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, typeof value === "boolean" ? { booleanValue: value } : typeof value === "number" ? { integerValue: String(value) } : { stringValue: value }]));
  global.fetch = async (url, init = {}) => {
    const token = init.headers?.authorization;
    if (url.includes("accounts:")) return registered ? reply(200, { idToken: "payer-token", localId: "payer" }) : reply(400, { error: { message: "INVALID_LOGIN_CREDENTIALS" } });
    if (url.includes("/invites/")) return state.invite && token !== "Bearer payer-token" ? reply(200, { fields: fields(state.invite) }) : reply(403);
    if (url.endsWith(":runQuery")) return reply(200, [{ document: { fields: { siteWorks: { arrayValue: { values: Array.from({ length: works }, () => ({ stringValue: "w" })) } } } } }]);
    if (url.includes("/referral_rewards/")) return token === "Bearer payer-token" ? (count ? reply(200, { fields: fields({ count }) }) : reply(404)) : reply(403);
    if (url.endsWith(":commit")) { state.commits.push(JSON.parse(init.body).writes); state.invite.rewarded = true; return reply(200); }
    throw new Error(`unexpected ${url}`);
  };
  return state;
}
const realDecode = loadSource("app/server/public-firestore.ts").decode;
const referralPayout = loadSource("app/server/orb-payout.ts", { "../orb-payout/model": model, "../invites/model": inviteModel, "./public-firestore": { documentsUrl: () => base, decode: realDecode }, "./user-firestore": loadSource("app/server/user-firestore.ts", { "./public-firestore": { documentsUrl: () => base, decode: realDecode } }) });

test("a friend who is ready pays the inviter 5 Orbs once, in one commit with the invite and the count", () => withEnv(async () => {
  const state = referralWorld();
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "paid");
  const [wallet, entry, invite, count] = state.commits[0];
  assert.match(wallet.update.name, /\/credit_wallets\/ref$/);
  assert.deepEqual(wallet.updateTransforms[0], { fieldPath: "balance", increment: { integerValue: "5" } });
  assert.match(entry.update.name, /\/credit_ledger\/referral_ref_friendUid$/);
  assert.equal(entry.update.fields.ref.stringValue, "friendUid");
  assert.deepEqual(entry.currentDocument, { exists: false });
  assert.match(invite.update.name, /\/invites\/friendUid$/);
  assert.match(count.update.name, /\/referral_rewards\/ref$/);
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "already");
  assert.equal(state.commits.length, 1);
}));

test("no payment before the page is ready, past 20 people, for code invites or when payout is off", () => withEnv(async () => {
  referralWorld({ works: 2 });
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "not-ready");
  referralWorld({ count: 20 });
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "cap");
  referralWorld({ invite: { via: "code", referrerUid: "", rewarded: false } });
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "none");
  referralWorld({ invite: null });
  assert.equal(await referralPayout.payReferral("stranger", "friendUid"), "none");
  referralWorld({ registered: false });
  assert.equal(await referralPayout.payReferral("friend", "friendUid"), "waiting");
}));
