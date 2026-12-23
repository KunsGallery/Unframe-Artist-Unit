// Runs the invite and opening-season stores (the browser's code) against firestore.rules.
const { readFileSync } = require("node:fs");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, collection, setDoc, updateDoc, Timestamp } = require("firebase/firestore");

const modules = {};
function load(dir, name) {
  const source = ts.transpileModule(readFileSync(`app/${dir}/${name}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, id => id.startsWith("./") ? modules[`${dir}/${id.slice(2)}`] : require(id));
  return modules[`${dir}/${name}`] = mod.exports;
}
const inviteModel = load("invites", "model");
const { inviteStore } = load("invites", "store");
const seasonModel = load("opening-season", "model");
const { seasonStore } = load("opening-season", "store");

let env;
const ctx = uid => uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
const invites = uid => inviteStore(ctx(uid).firestore());
const seasons = uid => seasonStore(ctx(uid).firestore());
const seed = work => env.withSecurityRulesDisabled(context => work(context.firestore()));
const ago = days => Timestamp.fromMillis(Date.now() - days * 86400000);
const day = 86400000;

async function artist(db, uid, { createdDays = 1, works = 0, published = true } = {}) {
  await setDoc(doc(db, "users", uid), { accountType: "artist", accessStatus: "open", publicSlug: uid, createdAt: ago(createdDays) });
  await setDoc(doc(db, "public_profiles", uid), { ownerUid: uid, slug: uid, published, artistName: `작가 ${uid}`, siteWorks: Array.from({ length: works }, (_, i) => ({ id: `w${i}` })) });
}

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-uau-season", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, "admins", "boss"), { active: true, role: "super_admin" });
    await artist(db, "ref", { createdDays: 60, works: 5 });
    await artist(db, "fresh", { createdDays: 1 });
    await artist(db, "old", { createdDays: 30 });
  });
});

test("an account can't be backdated when it is first made", async () => {
  const db = ctx("someone").firestore();
  await assertFails(setDoc(doc(db, "users", "someone"), { email: "", displayName: "", accessStatus: "open", createdAt: ago(1) }));
});

test("a new account takes one referral; old accounts and self-invites can't", async () => {
  const referrer = await invites("fresh").referrer("ref");
  assert.equal(referrer.uid, "ref");
  await assertSucceeds(invites("fresh").redeemReferral("fresh", "새 작가", referrer));
  const mine = await invites("fresh").myInvite("fresh");
  assert.ok(inviteModel.trialActive(mine));
  assert.equal(inviteModel.daysLeft(mine), 30);
  await assertFails(invites("fresh").redeemReferral("fresh", "다시", referrer));
  await assertFails(invites("old").redeemReferral("old", "오래된 계정", referrer));
  await assertFails(invites("ref").redeemReferral("ref", "나", { slug: "ref", uid: "ref" }));
  // A trial end far beyond 30 days is refused.
  await seed(db => artist(db, "greedy", { createdDays: 1 }));
  await assertFails(setDoc(doc(ctx("greedy").firestore(), "invites", "greedy"), { inviteeUid: "greedy", inviteeName: "x", via: "referral", referrerUid: "ref", referrerSlug: "ref", code: "", trialEndsAt: Timestamp.fromMillis(Date.now() + 365 * day), rewarded: false, createdAt: Timestamp.now() }));
});

test("the inviter collects 5 Orbs once the invited artist has a public page with 3 works", async () => {
  await invites("fresh").redeemReferral("fresh", "새 작가", await invites("fresh").referrer("ref"));
  const [invite] = await invites("ref").myInvitees("ref");
  assert.equal(invite.inviteeUid, "fresh");
  await assertFails(invites("ref").claimReward("ref", invite));
  await seed(db => artist(db, "fresh", { createdDays: 1, works: 3 }));
  await assertFails(invites("old").claimReward("old", invite));
  await assertSucceeds(invites("ref").claimReward("ref", invite));
  assert.equal((await getDoc(doc(ctx("ref").firestore(), "credit_wallets", "ref"))).data().balance, 5);
  assert.equal(await invites("ref").rewardCount("ref"), 1);
  await assertFails(invites("ref").claimReward("ref", invite));
  // The wallet can't be topped up by itself.
  await assertFails(updateDoc(doc(ctx("ref").firestore(), "credit_wallets", "ref"), { balance: 10 }));
});

test("referral rewards stop at 20 people", async () => {
  await invites("fresh").redeemReferral("fresh", "새 작가", await invites("fresh").referrer("ref"));
  await seed(async db => { await artist(db, "fresh", { createdDays: 1, works: 3 }); await setDoc(doc(db, "referral_rewards", "ref"), { count: 20, lastInvitee: "someone" }); });
  const [invite] = await invites("ref").myInvitees("ref");
  await assertFails(invites("ref").claimReward("ref", invite));
});

test("UNFRAME invite codes: editors make them, new accounts use them once", async () => {
  const code = { code: "UAU-OPEN", label: "오픈 행사", active: true, maxUses: 2, uses: 0, endsOn: "" };
  await assertFails(invites("ref").saveCode(code, true));
  await assertSucceeds(invites("boss").saveCode(code, true));
  await assert.rejects(invites("boss").saveCode(code, true), /code-exists/);
  const found = await invites().code("uau-open");
  assert.ok(inviteModel.codeOpen(found, inviteModel.kstToday()));
  await assertSucceeds(invites("fresh").redeemCode("fresh", "새 작가", found));
  assert.equal((await invites().code("UAU-OPEN")).uses, 1);
  await assertFails(invites("old").redeemCode("old", "오래된", found));
  await invites("boss").saveCode({ ...found, active: false }, false);
  await seed(db => artist(db, "fresh2", { createdDays: 2 }));
  await assertFails(invites("fresh2").redeemCode("fresh2", "늦음", await invites().code("UAU-OPEN")));
  assert.equal((await invites("boss").codes()).length, 1);
  await assertFails(invites("ref").codes());
});

function season(overrides = {}) {
  return { ...seasonModel.emptySeason("opening-2027"), title: "U.A.U 오프닝 시즌", startsAt: new Date(Date.now() - 2 * day), endsAt: new Date(Date.now() + 12 * day), published: true, ...overrides };
}

test("editors run the season; it stays hidden until published", async () => {
  await assertFails(seasons("ref").save(season()));
  await assertSucceeds(seasons("boss").save(season({ published: false })));
  assert.equal((await seasons().published()).length, 0);
  assert.equal((await seasons("boss").all()).length, 1);
  await seasons("boss").save(season());
  assert.equal((await seasons().published())[0].title, "U.A.U 오프닝 시즌");
});

test("artists who joined during the season enter; voters pick up to 3, never themselves", async () => {
  await seasons("boss").save(season());
  await seed(db => artist(db, "b2", { createdDays: 0.5 }));
  await assertSucceeds(seasons("fresh").enter("opening-2027", "fresh", "fresh", "새 작가"));
  await assertSucceeds(seasons("b2").enter("opening-2027", "b2", "b2", "작가 b2"));
  await assertFails(seasons("old").enter("opening-2027", "old", "old", "오래된"));
  await assertFails(seasons("ref").enter("opening-2027", "ref", "fresh", "남의 페이지"));
  assert.equal((await seasons().entries("opening-2027")).length, 2);

  await assertSucceeds(seasons("ref").vote("opening-2027", "ref", ["fresh", "b2"]));
  await assertSucceeds(seasons("ref").vote("opening-2027", "ref", ["fresh"]));
  await assertFails(seasons("ref").vote("opening-2027", "ref", ["a", "b", "c", "d"]));
  await assertFails(seasons("fresh").vote("opening-2027", "fresh", ["fresh"]));
  await assertFails(seasons("old").vote("opening-2027", "ref", ["fresh"]));
  await assertSucceeds(seasons("old").vote("opening-2027", "old", ["b2", "fresh"]));
  assert.deepEqual(await seasons("ref").myBallot("opening-2027", "ref"), ["fresh"]);

  // Ballots stay private; the editor sees them to score.
  await assertFails(seasons("ref").ballots("opening-2027"));
  const ballots = await seasons("boss").ballots("opening-2027");
  const rows = seasonModel.computeScores(season(), await seasons().entries("opening-2027"), ballots, []);
  assert.equal(rows[0].slug, "fresh");
  assert.equal(rows[0].votes, 2);
});

test("no entries or votes outside the season", async () => {
  await seasons("boss").save(season({ startsAt: new Date(Date.now() - 20 * day), endsAt: new Date(Date.now() - 6 * day) }));
  await assertFails(seasons("fresh").enter("opening-2027", "fresh", "fresh", "새 작가"));
  await assertFails(seasons("ref").vote("opening-2027", "ref", ["fresh"]));
});
