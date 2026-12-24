// Friend invites against firestore.rules: the browser's invite code, and the payout
// account's four-part commit (the same writes app/server/orb-payout.ts sends).
const { readFileSync } = require("node:fs");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, collection, setDoc, updateDoc, increment, serverTimestamp, writeBatch, Timestamp } = require("firebase/firestore");

const modules = {};
function load(name) {
  const source = ts.transpileModule(readFileSync(`app/invites/${name}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, id => id.startsWith("./") ? modules[id.slice(2)] : require(id));
  return modules[name] = mod.exports;
}
const model = load("model");
const { inviteStore } = load("store");

let env;
const ctx = uid => uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
const invites = uid => inviteStore(ctx(uid).firestore());
const seed = work => env.withSecurityRulesDisabled(context => work(context.firestore()));
const ago = days => Timestamp.fromMillis(Date.now() - days * 86400000);

async function artist(db, uid, { createdDays = 1, works = 0, published = true } = {}) {
  await setDoc(doc(db, "users", uid), { accountType: "artist", accessStatus: "open", publicSlug: uid, createdAt: ago(createdDays) });
  await setDoc(doc(db, "public_profiles", uid), { ownerUid: uid, slug: uid, published, artistName: `작가 ${uid}`, siteWorks: Array.from({ length: works }, (_, i) => ({ id: `w${i}` })) });
}

// What the server's payout account commits for one friend.
function pay(by, referrerUid, inviteeUid, { delta = 5, entryId = model.referralEntryId(referrerUid, inviteeUid), countBy = 1, flip = true } = {}) {
  const db = ctx(by).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "credit_wallets", referrerUid), { balance: increment(delta), lastEntry: entryId, updatedAt: serverTimestamp() }, { merge: true });
  batch.set(doc(db, "credit_ledger", entryId), { uid: referrerUid, delta, reason: "referral", ref: inviteeUid, by, createdAt: serverTimestamp() });
  if (flip) batch.update(doc(db, "invites", inviteeUid), { rewarded: true, rewardedAt: serverTimestamp() });
  batch.set(doc(db, "referral_rewards", referrerUid), { count: increment(countBy), lastInvitee: inviteeUid, updatedAt: serverTimestamp() }, { merge: true });
  return batch.commit();
}
const balance = async uid => (await getDoc(doc(ctx(uid).firestore(), "credit_wallets", uid))).data()?.balance;

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-uau-referral", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, "admins", "boss"), { active: true, role: "super_admin" });
    await setDoc(doc(db, "private_integrations", "orb_payout"), { uid: "payer" });
    await artist(db, "ref", { createdDays: 60, works: 5 });
    await artist(db, "fresh", { createdDays: 1 });
    await artist(db, "old", { createdDays: 30 });
  });
});

test("an account can't be backdated when it is first made", async () => {
  const db = ctx("someone").firestore();
  await assertFails(setDoc(doc(db, "users", "someone"), { email: "", displayName: "", accessStatus: "open", createdAt: ago(1) }));
});

test("a new account takes one referral and gets a public pass; old accounts and self-invites can't", async () => {
  const referrer = await invites("fresh").referrer("ref");
  assert.equal(referrer.uid, "ref");
  await assertSucceeds(invites("fresh").redeemReferral("fresh", "새 작가", referrer));
  const mine = await invites("fresh").myInvite("fresh");
  assert.ok(model.trialActive(mine));
  assert.equal(model.daysLeft(mine), 30);
  // Anyone can see the pass, and it says only until when.
  const pass = (await getDoc(doc(ctx().firestore(), "trial_passes", "fresh"))).data();
  assert.deepEqual(Object.keys(pass), ["endsAt"]);
  assert.deepEqual(await invites().activePasses(), ["fresh"]);
  await assertFails(invites("fresh").redeemReferral("fresh", "다시", referrer));
  await assertFails(updateDoc(doc(ctx("fresh").firestore(), "trial_passes", "fresh"), { endsAt: Timestamp.fromMillis(Date.now() + 400 * 86400000) }));
  await assertFails(invites("old").redeemReferral("old", "오래된 계정", referrer));
  await assertFails(invites("ref").redeemReferral("ref", "나", { slug: "ref", uid: "ref" }));
  // A second account can't point the link at its own page under another uid.
  await seed(db => artist(db, "twin", { createdDays: 1 }));
  await assertFails(invites("twin").redeemReferral("twin", "쌍둥이", { slug: "twin", uid: "ref" }));
  // A pass without an invite, or a trial longer than 30 days, is refused.
  await seed(db => artist(db, "greedy", { createdDays: 1 }));
  await assertFails(setDoc(doc(ctx("greedy").firestore(), "trial_passes", "greedy"), { endsAt: Timestamp.fromMillis(Date.now() + 30 * 86400000) }));
  const far = Timestamp.fromMillis(Date.now() + 365 * 86400000);
  const db = ctx("greedy").firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "invites", "greedy"), { inviteeUid: "greedy", inviteeName: "x", via: "referral", referrerUid: "ref", referrerSlug: "ref", code: "", trialEndsAt: far, rewarded: false, createdAt: serverTimestamp() });
  batch.set(doc(db, "trial_passes", "greedy"), { endsAt: far });
  await assertFails(batch.commit());
});

test("the payout account pays the inviter 5 Orbs once the friend's page is public with 3 works", async () => {
  await invites("fresh").redeemReferral("fresh", "새 작가", await invites("fresh").referrer("ref"));
  const [invite] = await invites("ref").myInvitees("ref");
  assert.equal(invite.inviteeUid, "fresh");
  await assertFails(pay("payer", "ref", "fresh"));
  await seed(db => artist(db, "fresh", { createdDays: 1, works: 3 }));
  await assertSucceeds(pay("payer", "ref", "fresh"));
  assert.equal(await balance("ref"), 5);
  assert.equal(await invites("ref").rewardCount("ref"), 1);
  assert.equal((await invites("ref").myInvitees("ref"))[0].rewarded, true);
  // Never twice for the same friend, under any entry name.
  await assertFails(pay("payer", "ref", "fresh"));
  await assertFails(pay("payer", "ref", "fresh", { entryId: "referral_ref_fresh_2" }));
});

test("nobody else can pay, and the payout account can't change the amount, the person or the count", async () => {
  await invites("fresh").redeemReferral("fresh", "새 작가", await invites("fresh").referrer("ref"));
  await seed(db => artist(db, "fresh", { createdDays: 1, works: 3 }));
  for (const who of ["ref", "fresh", "boss"]) await assertFails(pay(who, "ref", "fresh"));
  await assertFails(pay("payer", "ref", "fresh", { delta: 50 }));
  await assertFails(pay("payer", "old", "fresh"));
  await assertFails(pay("payer", "ref", "fresh", { countBy: 0 }));
  await assertFails(pay("payer", "ref", "fresh", { flip: false }));
  // The inviter can't mark it paid or top up the wallet alone.
  await assertFails(updateDoc(doc(ctx("ref").firestore(), "invites", "fresh"), { rewarded: true, rewardedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(ctx("ref").firestore(), "credit_wallets", "ref"), { balance: 5, lastEntry: "x", updatedAt: serverTimestamp() }));
  assert.equal(await balance("ref"), undefined);
});

test("rewards stop at 20 people", async () => {
  await invites("fresh").redeemReferral("fresh", "새 작가", await invites("fresh").referrer("ref"));
  await seed(async db => { await artist(db, "fresh", { createdDays: 1, works: 3 }); await setDoc(doc(db, "referral_rewards", "ref"), { count: 20, lastInvitee: "someone" }); });
  await assertFails(pay("payer", "ref", "fresh"));
});

test("code invites give the trial but never pay anyone", async () => {
  const code = { code: "UAU-OPEN", label: "오픈 행사", active: true, maxUses: 2, uses: 0, endsOn: "" };
  await assertFails(invites("ref").saveCode(code, true));
  await assertSucceeds(invites("boss").saveCode(code, true));
  await assert.rejects(invites("boss").saveCode(code, true), /code-exists/);
  const found = await invites().code("uau-open");
  assert.ok(model.codeOpen(found, model.kstToday()));
  await assertSucceeds(invites("fresh").redeemCode("fresh", "새 작가", found));
  assert.equal((await invites().code("UAU-OPEN")).uses, 1);
  await assertFails(invites("old").redeemCode("old", "오래된", found));
  await invites("boss").saveCode({ ...found, active: false }, false);
  await seed(db => artist(db, "fresh2", { createdDays: 2 }));
  await assertFails(invites("fresh2").redeemCode("fresh2", "늦음", await invites().code("UAU-OPEN")));
  await seed(db => artist(db, "fresh", { createdDays: 1, works: 3 }));
  await assertFails(pay("payer", "boss", "fresh"));
  assert.equal((await invites("boss").codes()).length, 1);
  await assertFails(invites("ref").codes());
});

test("the join import payout still works beside it", async () => {
  const db = ctx("payer").firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "credit_wallets", "fresh"), { balance: increment(3), lastEntry: "join_import_fresh", updatedAt: serverTimestamp() }, { merge: true });
  batch.set(doc(db, "credit_ledger", "join_import_fresh"), { uid: "fresh", delta: 3, reason: "join_import", by: "payer", createdAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
});
