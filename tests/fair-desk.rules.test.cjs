// Runs the fair desk store (the code the browser runs) against firestore.rules.
const { readFileSync } = require("node:fs");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp } = require("firebase/firestore");

const modules = {};
function load(name) {
  const source = ts.transpileModule(readFileSync(`app/fair-desk/${name}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, id => id.startsWith("./") ? modules[id.slice(2)] : require(id));
  return modules[name] = mod.exports;
}
const model = load("model");
const { fairStore } = load("store");

let env;
const ctx = (uid, email) => uid ? env.authenticatedContext(uid, email ? { email, email_verified: true } : {}) : env.unauthenticatedContext();
const store = (uid, email) => fairStore(ctx(uid, email).firestore());
const seed = work => env.withSecurityRulesDisabled(context => work(context.firestore()));
const kstToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const kstDaysFrom = days => new Date(Date.now() + 9 * 3600000 + days * 86400000).toISOString().slice(0, 10);

const gallery = { ...model.emptyGallery, nameKo: "언프레임", nameEn: "UNFRAME", contactName: "담당", contactEmail: "g@example.com" };
function desk(overrides = {}) {
  return { ...model.emptyDesk("seoul-small-fair", "org"), title: { ko: "서울 작은 아트페어", en: "Seoul Small Art Fair" }, applyCloses: kstDaysFrom(7), ...overrides };
}
async function openDesk(overrides = {}) {
  await store("org").createDesk(desk());
  await store("org").saveDesk(desk({ published: true, applicationsOpen: true, ...overrides }));
}
const application = (uid = "gal") => ({ ...model.newApplication("seoul-small-fair", uid, gallery), boothTypeId: "a" });

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-uau-fair", firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, "users", "org"), { accountType: "gallery", accessStatus: "approved" });
    await setDoc(doc(db, "users", "open"), { accountType: "gallery", accessStatus: "open" });
  });
});

test("approved professionals open a fair desk; others cannot", async () => {
  await assertSucceeds(store("org").createDesk(desk()));
  await assertFails(store("open").createDesk({ ...desk(), id: "another-fair", ownerUid: "open" }));
  await assertFails(store("org").createDesk({ ...desk(), id: "Bad Id!" }));
  // Not public until published.
  await assertFails(store().desk("seoul-small-fair"));
  await assertFails(store("open").desk("seoul-small-fair"));
  assert.equal((await store("org").myDesks("org")).length, 1);
});

test("committee members by email can run the desk but not change who is on it", async () => {
  await store("org").createDesk(desk({ staffEmails: ["staff@example.com"] }));
  const staff = store("staff", "staff@example.com");
  assert.equal((await staff.myDesks("staff", "staff@example.com")).length, 1);
  await assertSucceeds(staff.saveDesk(desk({ staffEmails: ["staff@example.com"], venue: "인사동" })));
  await assertFails(staff.saveDesk(desk({ staffEmails: ["staff@example.com", "x@example.com"] })));
  await assertFails(store("stranger", "x@example.com").saveDesk(desk({ staffEmails: ["staff@example.com"] })));
});

test("galleries apply while applications are open and only see their own", async () => {
  await openDesk();
  assert.equal((await store().desk("seoul-small-fair")).title.en, "Seoul Small Art Fair");
  await assertSucceeds(store("gal").apply(application()));
  await assertSucceeds(store("gal2").apply(application("gal2")));
  assert.equal((await store("gal").myApplications("gal")).length, 1);
  await assertFails(store("gal").applications("seoul-small-fair"));
  await assertFails(store("gal2").myApplication("seoul-small-fair", "gal"));
  assert.equal((await store("org").applications("seoul-small-fair")).length, 2);
  // Someone cannot apply in another gallery's name, or arrive already confirmed.
  await assertFails(setDoc(doc(ctx("gal3").firestore(), "fair_applications", "seoul-small-fair__gal"), { ...application("gal"), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  const raw = { ...application("gal3") }; delete raw.id;
  await assertFails(setDoc(doc(ctx("gal3").firestore(), "fair_applications", "seoul-small-fair__gal3"), { ...raw, status: "confirmed", createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
});

test("applications close after the last day and when the committee closes them", async () => {
  await openDesk({ applyCloses: kstDaysFrom(-1) });
  await assertFails(store("gal").apply(application()));
  await store("org").saveDesk(desk({ published: true, applicationsOpen: true, applyCloses: kstToday() }));
  await assertSucceeds(store("gal").apply(application()));
  await store("org").saveDesk(desk({ published: true, applicationsOpen: false, applyCloses: kstDaysFrom(7) }));
  await assertFails(store("gal2").apply(application("gal2")));
});

test("only the committee decides; the gallery fills its booth once confirmed", async () => {
  await openDesk();
  await store("gal").apply(application());
  const gal = store("gal");
  const mine = await gal.myApplication("seoul-small-fair", "gal");
  await assertSucceeds(gal.saveDetails({ ...mine, message: "잘 부탁드려요" }));
  await assertFails(gal.decide(mine, { status: "confirmed" }));
  await assertFails(gal.saveExhibits({ ...mine, artists: [{ id: "a1", nameKo: "가", nameEn: "Ga", profileSlug: "" }] }, false));

  await assertSucceeds(store("org").decide(mine, { status: "confirmed", paymentStatus: "paid", boothNumber: "A-01" }));
  await assertFails(store("org").decide(mine, { exhibitStatus: "submitted" }));
  await assertFails(gal.saveDetails({ ...mine, message: "after decision" }));
  const artists = [{ id: "a1", nameKo: "가나", nameEn: "Gana", profileSlug: "" }];
  const work = { id: "w1", artistId: "a1", titleKo: "제목", titleEn: "Title", year: "2026", mediumKo: "캔버스에 유채", mediumEn: "Oil on canvas", height: "60", width: "45", depth: "", unit: "cm", imageUrl: "https://example.com/a.jpg", priceDisplay: "price", price: "3000000", currency: "KRW" };
  await assertSucceeds(gal.saveExhibits({ ...mine, artists, works: [work, { ...work, id: "w2", priceDisplay: "hidden" }] }, true));
  await assertFails(updateDoc(doc(ctx("gal").firestore(), "fair_applications", "seoul-small-fair__gal"), { paymentStatus: "refunded", updatedAt: serverTimestamp() }));
  await assertSucceeds(store("org").saveNote("seoul-small-fair", "gal", "좋은 부스"));
  await assertFails(gal.note("seoul-small-fair", "gal"));

  // Publishing the exhibitor page.
  const apps = await store("org").applications("seoul-small-fair");
  assert.equal(await store("org").publish(await store("org").desk("seoul-small-fair"), apps), 1);
  const shown = await store().exhibitors("seoul-small-fair");
  assert.equal(shown.length, 1);
  assert.equal(shown[0].works[0].priceLabel, "₩3,000,000");
  assert.equal(shown[0].works[1].priceLabel, "");
  assert.equal("price" in shown[0].works[1], false);
  await store("org").unpublish(await store("org").desk("seoul-small-fair"));
  await assertFails(store().exhibitors("seoul-small-fair"));
  // Galleries cannot write the public copy themselves.
  await assertFails(setDoc(doc(ctx("gal").firestore(), "fair_exhibitors", "seoul-small-fair__gal"), { ...model.publicExhibitor({ ...mine, status: "confirmed" }), updatedAt: serverTimestamp() }));
});

test("a gallery can withdraw before a decision", async () => {
  await openDesk();
  await store("gal").apply(application());
  const mine = await store("gal").myApplication("seoul-small-fair", "gal");
  await assertSucceeds(store("gal").withdraw(mine));
  assert.equal((await store("gal").myApplication("seoul-small-fair", "gal")).status, "withdrawn");
});
