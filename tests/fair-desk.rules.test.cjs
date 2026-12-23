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

async function confirmedBooth() {
  await openDesk();
  await store("gal").apply(application());
  const mine = await store("gal").myApplication("seoul-small-fair", "gal");
  await store("org").decide(mine, { status: "confirmed", boothNumber: "A-01", loadInSlot: "5월 1일 10:00" });
  const artists = [{ id: "a1", nameKo: "가나", nameEn: "Gana", profileSlug: "" }];
  const work = { id: "w1", artistId: "a1", titleKo: "제목", titleEn: "Title", year: "2026", mediumKo: "", mediumEn: "", height: "60", width: "45", depth: "", unit: "cm", imageUrl: "https://example.com/a.jpg", priceDisplay: "price", price: "3000000", currency: "KRW" };
  await store("gal").saveExhibits({ ...mine, artists, works: [work] }, true);
  const apps = await store("org").applications("seoul-small-fair");
  await store("org").publish(await store("org").desk("seoul-small-fair"), apps);
  return store("gal").myApplication("seoul-small-fair", "gal");
}

test("notices reach confirmed galleries only, and galleries tick their own deadlines", async () => {
  const mine = await confirmedBooth();
  await store("gal2").apply(application("gal2"));
  await assertSucceeds(store("org").postNotice("seoul-small-fair", "반입 안내", "5월 1일 10시"));
  assert.equal((await store("gal").notices("seoul-small-fair")).length, 1);
  await assertFails(store("gal2").notices("seoul-small-fair"));
  await assertFails(store("gal").postNotice("seoul-small-fair", "가짜 공지", ""));
  assert.equal(mine.loadInSlot, "5월 1일 10:00");
  await assertSucceeds(store("gal").markDeadlines(mine, ["photos"]));
  await assertFails(store("gal").decide(mine, { loadInSlot: "anytime" }));
});

test("sales and QR inquiries stay with the gallery: no committee or admin access", async () => {
  await seed(db => setDoc(doc(db, "admins", "boss"), { active: true, role: "super_admin" }));
  const mine = await confirmedBooth();
  // A visitor without an account asks about a work.
  await assertSucceeds(store().sendInquiry({ fairId: "seoul-small-fair", galleryUid: "gal", workId: "w1", workTitle: "Title", name: "방문객", contact: "v@example.com", message: "가격이 궁금해요" }));
  assert.equal((await store("gal").myInquiries("seoul-small-fair", "gal")).length, 1);
  await assertFails(getDocs(query(collection(ctx("org").firestore(), "fair_inquiries"), where("fairId", "==", "seoul-small-fair"))));
  await assertFails(getDocs(query(collection(ctx("boss").firestore(), "fair_inquiries"), where("galleryUid", "==", "gal"))));
  assert.notEqual(await store().sendInquiry({ fairId: "seoul-small-fair", galleryUid: "nobody", workId: "w1", workTitle: "", name: "a", contact: "a@example.com", message: "c" }), "sent");

  const entries = [{ workId: "w1", status: "sold", amount: "3000000", note: "VIP" }];
  await assertSucceeds(store("gal").saveSales("seoul-small-fair", "gal", entries));
  assert.equal((await store("gal").mySales("seoul-small-fair", "gal"))[0].amount, "3000000");
  await assertFails(store("org").mySales("seoul-small-fair", "gal"));
  await assertFails(store("boss").mySales("seoul-small-fair", "gal"));
  await assertFails(store("org").saveSales("seoul-small-fair", "gal", []));

  // The public booth shows "sold" without the amount, and a committee republish keeps it.
  await assertSucceeds(store("gal").refreshMyBooth(mine, entries));
  let shown = await store().exhibitors("seoul-small-fair");
  assert.equal(shown[0].works[0].status, "sold");
  assert.equal(shown[0].works[0].priceLabel, "");
  await store("org").publish(await store("org").desk("seoul-small-fair"), await store("org").applications("seoul-small-fair"));
  shown = await store().exhibitors("seoul-small-fair");
  assert.equal(shown[0].works[0].status, "sold");
  // Another gallery can't touch this booth's public copy.
  await assertFails(updateDoc(doc(ctx("gal2").firestore(), "fair_exhibitors", "seoul-small-fair__gal"), { works: [], updatedAt: serverTimestamp() }));
});

test("the floor plan, booths and schedule save with the desk", async () => {
  await store("org").createDesk(desk());
  const booths = Array.from({ length: 3 }, (_, i) => ({ id: `b${i}`, number: `A-0${i + 1}`, x: 10 * i, y: 10, w: 8, h: 8 }));
  await assertSucceeds(store("org").saveDesk(desk({ booths, floorPlan: { imageUrl: "https://example.com/plan.png", aspect: 0.5 }, schedule: [{ id: "s1", label: "반입", date: kstToday(), time: "10:00-18:00" }] })));
  const saved = await store("org").desk("seoul-small-fair");
  assert.equal(saved.booths.length, 3);
  assert.equal(saved.floorPlan.aspect, 0.5);
  await assertFails(store("org").saveDesk(desk({ booths: Array.from({ length: 201 }, (_, i) => ({ id: `b${i}`, number: `${i}`, x: 0, y: 0, w: 1, h: 1 })) })));
});

test("QR inquiries resist spam: one per contact per work, no links, a real contact, 30 a day", async () => {
  await confirmedBooth();
  const base = { fairId: "seoul-small-fair", galleryUid: "gal", workId: "w1", workTitle: "Title", name: "방문객", contact: "v@example.com", message: "가격이 궁금해요" };
  assert.equal(await store().sendInquiry(base), "sent");
  // Same contact, same work: the first message stays and nothing new is added.
  assert.equal(await store().sendInquiry({ ...base, message: "다시" }), "duplicate");
  assert.equal(await store().sendInquiry({ ...base, contact: " V@Example.com " }), "duplicate");
  assert.equal(await store().sendInquiry({ ...base, contact: "010-1234-5678" }), "sent");
  // Links and made-up contacts are refused.
  assert.notEqual(await store().sendInquiry({ ...base, contact: "w@example.com", message: "보세요 https://spam.example" }), "sent");
  assert.notEqual(await store().sendInquiry({ ...base, contact: "아무거나" }), "sent");
  assert.equal((await store("gal").myInquiries("seoul-small-fair", "gal")).length, 2);
  // The counter can't be pushed up without a new inquiry.
  const db = ctx().firestore();
  const counter = (await getDoc(doc(db, "fair_inquiry_counts", "seoul-small-fair__gal"))).data();
  assert.equal(counter.count, 2);
  await assertFails(setDoc(doc(db, "fair_inquiry_counts", "seoul-small-fair__gal"), { day: counter.day, count: 3, last: "seoul-small-fair__gal__w1__x" }));
  // A full booth says so.
  await seed(db => setDoc(doc(db, "fair_inquiry_counts", "seoul-small-fair__gal"), { day: counter.day, count: 30, last: "x" }));
  assert.equal(await store().sendInquiry({ ...base, contact: "late@example.com" }), "full");
});

