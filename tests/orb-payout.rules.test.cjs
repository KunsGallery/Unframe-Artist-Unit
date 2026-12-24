// Needs the Firestore emulator on 127.0.0.1:8080, like the other *.rules tests.
const { readFile } = require("node:fs/promises");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, increment, serverTimestamp, setDoc, updateDoc, writeBatch } = require("firebase/firestore");

let testEnv;
before(async () => {
  testEnv = await initializeTestEnvironment({ projectId: "demo-uau-orb-payout", firestore: { host: "127.0.0.1", port: 8080, rules: await readFile("firestore.rules", "utf8") } });
});
after(async () => { await testEnv?.cleanup(); });
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await setDoc(doc(firestore, "admins", "super"), { role: "super_admin", active: true });
    await setDoc(doc(firestore, "admins", "editor"), { role: "editor", active: true });
    await setDoc(doc(firestore, "users", "artist"), { accountType: "artist" });
    await setDoc(doc(firestore, "users", "second"), { accountType: "artist" });
    await setDoc(doc(firestore, "users", "collector"), { accountType: "collector" });
    await setDoc(doc(firestore, "credit_wallets", "second"), { balance: 4, lastEntry: "seed", updatedAt: new Date() });
    await setDoc(doc(firestore, "private_integrations", "orb_payout"), { uid: "payer" });
    await setDoc(doc(firestore, "private_integrations", "imweb"), { sealed: "x" });
  });
});
const as = (uid) => testEnv.authenticatedContext(uid).firestore();
const pay = (by, uid, { delta = 3, walletDelta = delta, reason = "join_import", entryId = `join_import_${uid}`, extra = {}, signed = by } = {}) => {
  const firestore = as(by);
  const batch = writeBatch(firestore);
  batch.set(doc(firestore, "credit_wallets", uid), { balance: increment(walletDelta), lastEntry: entryId, updatedAt: serverTimestamp() }, { merge: true });
  batch.set(doc(firestore, "credit_ledger", entryId), { uid, delta, reason, by: signed, createdAt: serverTimestamp(), ...extra });
  return batch.commit();
};

test("the payout account pays each artist once, into a new or an existing wallet", async () => {
  await assertSucceeds(pay("payer", "artist"));
  await assertSucceeds(pay("payer", "second"));
  assert.equal((await getDoc(doc(as("artist"), "credit_wallets", "artist"))).data().balance, 3);
  assert.equal((await getDoc(doc(as("second"), "credit_wallets", "second"))).data().balance, 7);
  await assertFails(pay("payer", "artist"));
  await assertFails(pay("payer", "artist", { entryId: "join_import_artist_2" }));
});

test("it can't pay another amount, reason, entry or person", async () => {
  await assertFails(pay("payer", "artist", { delta: 5 }));
  await assertFails(pay("payer", "artist", { walletDelta: 30 }));
  await assertFails(pay("payer", "artist", { reason: "admin_grant" }));
  await assertFails(pay("payer", "artist", { entryId: "join_import_second" }));
  await assertFails(pay("payer", "artist", { signed: "super" }));
  await assertFails(pay("payer", "artist", { extra: { note: "x" } }));
  await assertFails(pay("payer", "collector"));
  await assertFails(updateDoc(doc(as("payer"), "credit_wallets", "second"), { balance: 100 }));
  await assertFails(getDoc(doc(as("payer"), "users", "artist")));
});

test("artists and admins can't use this path, and nobody registers themselves", async () => {
  await assertFails(pay("artist", "artist"));
  await assertFails(pay("second", "artist"));
  await assertFails(pay("editor", "artist"));
  for (const uid of ["artist", "payer", "editor"]) await assertFails(setDoc(doc(as(uid), "private_integrations", "orb_payout"), { uid }));
  await assertSucceeds(getDoc(doc(as("payer"), "private_integrations", "orb_payout")));
  await assertFails(getDoc(doc(as("artist"), "private_integrations", "orb_payout")));
  await assertFails(getDoc(doc(as("payer"), "private_integrations", "imweb")));
});

test("removing the registration stops payment, and staff grants still work", async () => {
  const { deleteDoc } = require("firebase/firestore");
  await assertSucceeds(deleteDoc(doc(as("super"), "private_integrations", "orb_payout")));
  await assertFails(pay("payer", "artist"));
  await assertSucceeds(pay("editor", "artist", { reason: "admin_grant", extra: { note: "join", ref: "join-import" } }));
  await assertSucceeds(setDoc(doc(as("super"), "private_integrations", "orb_payout"), { uid: "payer" }));
  await assertFails(pay("payer", "artist"));
});
