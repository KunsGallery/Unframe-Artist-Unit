// Runs the code the browser runs (service + Firestore SDK store) against the
// real firestore.rules, then tries to get past the rules without that code.
const { readFileSync } = require("node:fs");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } = require("firebase/firestore");

const modules = {};
function load(name) {
  const source = ts.transpileModule(readFileSync(`app/artist-support/${name}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, id => id.startsWith("./") ? modules[id.slice(2)] : require(id));
  return modules[name] = mod.exports;
}
const { addCalendarMonths, feedbackAccess, kstDate, toKstInput } = load("model");
const { firestoreSupportStore } = load("firestore-store");
const { readArtistSupport, writeArtistSupport } = load("service");

const rules = readFileSync("firestore.rules", "utf8");
const firestore = text => ({ host: "127.0.0.1", port: 8080, rules: text });
const now = new Date();
const today = kstDate(now);
const at = hours => new Date(now.getTime() + hours * 3600000);
const paid = { tier: "member", startedAt: today, expiresAt: addCalendarMonths(today, 12) };
const ask = { question: "질문", works: "작품", mode: "written" };
const draft = { title: "Session", guest: "Guest", intro: "", place: "Insadong", seats: 1, opensAt: toKstInput(at(-1).toISOString()), closesAt: toKstInput(at(24).toISOString()), startsAt: toKstInput(at(48).toISOString()) };
const code = (promise, expected) => assert.rejects(promise, error => { assert.equal(error.code, expected); return true; });

let env, clockEnv;
const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const read = (uid, view, id) => readArtistSupport(firestoreSupportStore(db(uid)), view, uid ?? "", id);
const write = (uid, action, input) => writeArtistSupport(firestoreSupportStore(db(uid)), action, uid, input);
const seed = work => env.withSecurityRulesDisabled(context => work(context.firestore()));

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-uau-support", firestore: firestore(rules) });
  const clock = "return request.time + duration.value(9, 'h');";
  assert.ok(rules.includes(clock));
  clockEnv = await initializeTestEnvironment({ projectId: "demo-uau-support-clock", firestore: firestore(rules.replace(clock, "return get(/databases/$(database)/documents/test_clock/now).data.kst;")) });
});
after(() => Promise.all([env?.cleanup(), clockEnv?.cleanup()]));
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async f => {
    for (const [uid, slug] of [["member", "real"], ["free", "free-page"], ["thief", "real"], ["nopage", "gone"]]) await setDoc(doc(f, "users", uid), { accountType: "artist", artistName: uid + " name", displayName: uid, publicSlug: slug });
    await setDoc(doc(f, "users", "gallery"), { accountType: "gallery", displayName: "Gallery" });
    await setDoc(doc(f, "public_profiles", "real"), { ownerUid: "member", published: false, membership: paid });
    await setDoc(doc(f, "public_profiles", "free-page"), { ownerUid: "free", published: true });
    for (const role of ["curator", "finance"]) await setDoc(doc(f, "admins", role), { active: true, role });
  });
});

test("feedback: a paid artist asks once per half and only staff and that artist see it", async () => {
  await code(write("free", "feedback", ask), "free");
  await code(write("thief", "feedback", ask), "free");
  await code(write("nopage", "feedback", ask), "free");
  await code(write("gallery", "feedback", ask), "not_artist");
  const jobs = await Promise.allSettled([write("member", "feedback", ask), write("member", "feedback", ask)]);
  assert.equal(jobs.filter(x => x.status === "fulfilled").length, 1);
  assert.equal(jobs.find(x => x.status === "rejected").reason.code, "used");
  const { id } = jobs.find(x => x.status === "fulfilled").value;
  const mine = await read("member", "feedback");
  assert.equal(mine.requests.length, 1);
  assert.ok(Math.abs(Date.parse(mine.requests[0].createdAt) - Date.now()) < 120000);

  await assertFails(getDoc(doc(db("free"), "artist_feedback_requests", id)));
  await assertFails(getDocs(collection(db("free"), "artist_feedback_requests")));
  await assertFails(getDoc(doc(db("finance"), "artist_feedback_requests", id)));
  await code(read("finance", "admin"), "staff");
  await code(write("finance", "answer", { id, reply: "no" }), "staff");
  assert.equal((await read("curator", "admin")).requests[0].artistName, "member name");
  await write("curator", "answer", { id, reply: "답변" });
  await code(write("curator", "answer", { id, reply: "again" }), "not_pending");
  assert.equal((await read("member", "feedback")).requests[0].reply, "답변");
  // Who answered is kept, but only for staff.
  assert.equal((await getDoc(doc(db("curator"), "artist_support_staff", id))).data().by, "curator");
  await assertFails(getDoc(doc(db("member"), "artist_support_staff", id)));
});

test("feedback: the rules refuse forged requests written without the app", async () => {
  const id = `member__${today}__1`;
  const good = { uid: "member", artistName: "member name", term: today, slot: 1, ...ask, status: "received", createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
  const put = (uid, docId, data) => setDoc(doc(db(uid), "artist_feedback_requests", docId), data);
  await assertFails(put(null, id, good));
  await assertFails(put("free", id, good));
  await assertFails(put("free", `free__${today}__1`, { ...good, uid: "free", artistName: "free name" }));
  await assertFails(put("thief", `thief__${today}__1`, { ...good, uid: "thief", artistName: "thief name" }));
  await assertFails(put("member", `member__${today}__2`, { ...good, slot: 2 }));
  await assertFails(put("member", "member__extra", good));
  for (const change of [{ status: "answered" }, { reply: "self" }, { artistName: "UNFRAME" }, { question: "" }, { question: "x".repeat(501) }, { works: "x".repeat(401) }, { mode: "call" }, { createdAt: Timestamp.fromDate(at(-24)) }, { term: "2020-01-01" }]) await assertFails(put("member", id, { ...good, ...change }));
  await assertSucceeds(put("member", id, good));
  await assertFails(updateDoc(doc(db("member"), "artist_feedback_requests", id), { question: "changed" }));
  // Staff cannot answer without signing the change.
  await assertFails(updateDoc(doc(db("curator"), "artist_feedback_requests", id), { reply: "x", status: "answered", updatedAt: serverTimestamp() }));
});

test("the rules and the app agree on every membership half, including short months", async () => {
  const artist = { accountType: "artist", publicSlug: "page", artistName: "A" };
  const cases = [];
  for (const start of ["2026-08-31", "2027-08-31", "2026-08-30", "2026-12-19", "2027-12-31", "2028-02-29", "2026-01-01", "2026-03-31"]) {
    for (const expires of [addCalendarMonths(start, 12), addCalendarMonths(start, 3)]) {
      const edges = [start, addCalendarMonths(start, 6), addCalendarMonths(start, 12), expires];
      for (const day of new Set(edges.flatMap(edge => [-1, 0, 1].map(n => new Date(Date.parse(edge) + n * 86400000).toISOString().slice(0, 10))))) cases.push({ start, expires, day });
    }
  }
  let allowed = 0;
  for (const { start, expires, day } of cases) for (const clock of ["T00:00:00Z", "T23:59:59Z"]) {
    const kst = new Date(day + clock);
    const membership = { tier: "founding", startedAt: start, expiresAt: expires };
    await clockEnv.clearFirestore();
    await clockEnv.withSecurityRulesDisabled(async context => {
      const f = context.firestore();
      await setDoc(doc(f, "users", "a"), artist);
      await setDoc(doc(f, "public_profiles", "page"), { ownerUid: "a", membership });
      await setDoc(doc(f, "test_clock", "now"), { kst });
    });
    const access = feedbackAccess(artist, membership, new Date(kst.getTime() - 9 * 3600000));
    for (const slot of [1, 2]) {
      const attempt = setDoc(doc(clockEnv.authenticatedContext("a").firestore(), "artist_feedback_requests", `a__${start}__${slot}`), { uid: "a", artistName: "A", term: start, slot, ...ask, status: "received", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      const expected = access.state === "eligible" && access.slot === slot;
      const actual = await attempt.then(() => true, error => { assert.equal(error.code, "permission-denied"); return false; });
      assert.equal(actual, expected, JSON.stringify({ start, expires, kst, slot, access }));
      if (actual) allowed++;
    }
  }
  assert.ok(allowed > 40);
});

test("Open Table: drafts stay private, artists apply once, capacity holds", async () => {
  await code(write("member", "save_table", draft), "staff");
  const { id } = await write("curator", "save_table", draft);
  assert.deepEqual(await read(null, "tables"), { events: [] });
  await assertFails(getDoc(doc(db(null), "guest_open_tables", id)));
  const application = { eventId: id, story: "사연", question: "질문" };
  await code(write("free", "apply", application), "closed");
  await write("curator", "table_state", { id, state: "publish" });
  const [event] = (await read(null, "tables")).events;
  assert.equal(event.isOpen, true);
  assert.equal(toKstInput(event.startsAt), draft.startsAt);
  // Anyone can read the raw document, so it must hold nothing about staff or applicants.
  assert.deepEqual(Object.keys((await getDoc(doc(db(null), "guest_open_tables", id))).data()).sort(), ["closed", "closesAt", "createdAt", "guest", "intro", "opensAt", "place", "published", "seats", "startsAt", "title", "updatedAt"]);

  await code(write("gallery", "apply", application), "not_artist");
  await write("free", "apply", application);
  await write("member", "apply", application);
  await code(write("free", "apply", application), "applied");
  await code(read("member", "review", id), "staff");
  await assertFails(getDoc(doc(db("member"), "guest_open_table_applications", `${id}__free`)));
  await assertFails(getDocs(query(collection(db("member"), "guest_open_table_applications"), where("eventId", "==", id))));

  // Two staff decisions at once cannot pass one seat.
  const pick = uid => write("curator", "decision", { id: `${id}__${uid}`, status: "selected", reply: "결과" });
  const picks = await Promise.allSettled([pick("free"), pick("member")]);
  assert.equal(picks.filter(x => x.status === "fulfilled").length, 1);
  assert.equal(picks.find(x => x.status === "rejected").reason.code, "capacity");
  const applications = (await read("curator", "review", id)).applications;
  const chosen = applications.find(x => x.status === "selected").id.split("__")[1];
  const other = chosen === "free" ? "member" : "free";
  assert.equal((await read(chosen, "applications")).applications[0].reply, "결과");
  assert.equal((await read(other, "applications")).applications[0].status, "received");
  await write("curator", "decision", { id: `${id}__${chosen}`, status: "not_selected", reply: "" });
  await pick(other);
  assert.equal((await getDoc(doc(db("curator"), "artist_support_staff", id))).data().selectedCount, 1);

  await write("curator", "save_table", { ...draft, id, seats: 2, title: "Renamed" });
  assert.equal((await read(null, "tables")).events[0].title, "Renamed");
  await write("curator", "table_state", { id, state: "close" });
  await code(write("nopage", "apply", application), "closed");
  await write("curator", "table_state", { id, state: "hide" });
  assert.deepEqual(await read(null, "tables"), { events: [] });
  assert.equal((await read(other, "applications")).applications[0].status, "selected");
});

test("Open Table: the rules refuse writes made without the app", async () => {
  const table = { title: "T", guest: "G", intro: "", place: "P", seats: 1, published: true, closed: false, opensAt: at(-1), closesAt: at(1), startsAt: at(2), createdAt: at(-5), updatedAt: at(-5) };
  const states = { open1234: {}, soon1234: { opensAt: at(0.5) }, past1234: { opensAt: at(-3), closesAt: at(-1) }, shut1234: { closed: true }, hide1234: { published: false } };
  await seed(async f => { for (const [id, change] of Object.entries(states)) {
    await setDoc(doc(f, "guest_open_tables", id), { ...table, ...change });
    await setDoc(doc(f, "artist_support_staff", id), { by: "curator", at: at(-5), selectedCount: 0 });
  } });
  const good = id => ({ uid: "free", artistName: "free name", eventId: id, eventTitle: "T", story: "s", question: "q", status: "received", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const apply = (uid, id, data = good(id)) => setDoc(doc(db(uid), "guest_open_table_applications", `${id}__${uid}`), data);
  for (const id of ["soon1234", "past1234", "shut1234", "hide1234", "none1234"]) await assertFails(apply("free", id));
  await assertFails(apply("member", "open1234"));
  await assertFails(apply("gallery", "open1234", { ...good("open1234"), uid: "gallery", artistName: "Gallery" }));
  for (const change of [{ status: "selected" }, { reply: "x" }, { eventTitle: "Other" }, { story: "x".repeat(801) }, { artistName: "UNFRAME" }]) await assertFails(apply("free", "open1234", { ...good("open1234"), ...change }));
  await assertSucceeds(apply("free", "open1234"));
  const mine = `open1234__free`;
  await assertFails(updateDoc(doc(db("free"), "guest_open_table_applications", mine), { status: "selected" }));
  await assertFails(updateDoc(doc(db("free"), "guest_open_tables", "open1234"), { seats: 50 }));
  await assertFails(setDoc(doc(db("finance"), "artist_support_staff", "x"), { by: "finance", at: serverTimestamp() }));

  // Even staff must move the count with the decision and stay within the seats.
  const staff = db("curator");
  const decide = count => {
    const batch = writeBatch(staff);
    batch.update(doc(staff, "guest_open_table_applications", mine), { status: "selected", reply: "", updatedAt: serverTimestamp() });
    batch.set(doc(staff, "artist_support_staff", mine), { by: "curator", at: serverTimestamp() });
    batch.update(doc(staff, "artist_support_staff", "open1234"), { by: "curator", at: serverTimestamp(), selectedCount: count });
    return batch.commit();
  };
  await assertFails(decide(0));
  await assertFails(decide(2));
  await assertSucceeds(decide(1));
  const publish = writeBatch(staff);
  publish.update(doc(staff, "guest_open_tables", "past1234"), { closed: false, published: true, updatedAt: serverTimestamp() });
  await assertFails(publish.commit());
  await code(write("curator", "table_state", { id: "past1234", state: "publish" }), "dates");
  await code(write("curator", "save_table", { ...draft, id: "open1234", seats: 0 }), "fields");
});
