const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const ts = require("typescript");

function load(path, loader = require) {
  const source = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022} }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", source)(mod, mod.exports, loader);
  return mod.exports;
}
const model = load("app/artist-support/model.ts");
const { readArtistSupport, writeArtistSupport } = load("app/artist-support/service.ts", name => name === "./model" ? model : require(name));
const { feedbackAccess, addCalendarMonths, kstTime, serverTime } = model;
const start = new Date("2026-12-19T12:00:00.000Z");
const artist = { accountType: "artist", publicSlug: "real", artistName: "Private Artist Name" };
const paid = { tier: "member", startedAt: "2026-12-19", expiresAt: "2027-12-18" };
const text = { question: "Private question", works: "One work", mode: "written" };
const draft = { title: "Test session", guest: "Test guest", intro: "", place: "Insadong", seats: 1, opensAt: "2026-12-19T00:00", closesAt: "2026-12-21T18:00", startsAt: "2026-12-22T14:00" };

// What the Firestore store reads back: dates and server times as ISO strings.
const stored = values => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === serverTime ? start.toISOString() : value instanceof Date ? value.toISOString() : value]));

function fixture() {
  const rows = new Map(Object.entries({
    "users/member": artist, "users/another": {accountType:"artist", publicSlug:"real"}, "users/gallery": {accountType:"gallery"},
    "public_profiles/real": { ownerUid:"member", membership: paid }, "admins/curator": {active:true,role:"curator"},
    "admins/finance": {active:true,role:"finance"}, "credit_wallets/member": {balance:7},
  }));
  let queue = Promise.resolve();
  async function read(path) { return structuredClone(rows.get(path) ?? null); }
  return { rows, store: {
    read, async list(collection, opts) {
      return [...rows].filter(([key, v]) => key.startsWith(collection + "/") && (!opts.equal || v[opts.equal.field] === opts.equal.value))
        .slice(0, opts.limit).map(([key, data]) => ({id:key.split("/")[1],data:structuredClone(data)}));
    },
    transaction(work) {
      const next = queue.then(async () => {
        const writes = [];
        const value = await work({read, write: w => writes.push(w)});
        for (const w of writes) rows.set(w.path, {...(w.merge ? rows.get(w.path) : {}), ...stored(w.values)});
        return value;
      });
      queue = next.catch(() => undefined);
      return next;
    },
  }};
}
function expectCode(promise, code) { return assert.rejects(promise, error => error.code === code); }
test("calendar halves begin at midnight KST, clamp month ends and stop at term expiry", () => {
  assert.equal(addCalendarMonths("2027-08-31", 6), "2028-02-29");
  assert.equal(addCalendarMonths("2026-08-31", 6), "2027-02-28");
  assert.equal(kstTime("2026-12-19T24:00"), null);
  assert.equal(kstTime("2026-02-30T10:00"), null);
  assert.deepEqual(feedbackAccess(artist, paid, new Date("2027-06-18T14:59:59Z")), {state:"eligible",slot:1,term:"2026-12-19",start:"2026-12-19",end:"2027-06-18"});
  assert.deepEqual(feedbackAccess(artist, paid, new Date("2027-06-18T15:00:00Z")), {state:"eligible",slot:2,term:"2026-12-19",start:"2027-06-19",end:"2027-12-18"});
  assert.equal(feedbackAccess(artist, paid, new Date("2027-12-18T15:00:00Z")).state, "inactive");
  assert.equal(feedbackAccess(artist, {tier:"member"}, start).state, "dates");
});
test("paid feedback is once per half, owner-scoped and never touches Orbs", async () => {
  const { store, rows } = fixture();
  await expectCode(writeArtistSupport(store,"feedback","another",text,start), "free");
  await expectCode(writeArtistSupport(store,"feedback","gallery",text,start), "not_artist");
  const jobs = await Promise.allSettled([writeArtistSupport(store,"feedback","member",text,start), writeArtistSupport(store,"feedback","member",text,start)]);
  assert.equal(jobs.filter(x => x.status === "fulfilled").length,1);
  assert.equal(jobs.find(x => x.status === "rejected").reason.code,"used");
  const later = new Date("2027-06-18T15:00:00Z");
  const second = await writeArtistSupport(store,"feedback","member",{...text,mode:"in_person"},later);
  assert.equal((await readArtistSupport(store,"feedback","member",undefined,later)).requests.length,2);
  assert.equal((await readArtistSupport(store,"feedback","another")).requests.length,0);
  assert.equal(rows.get("credit_wallets/member").balance,7);
  await expectCode(writeArtistSupport(store,"answer","finance",{id:second.id,reply:"private"}), "staff");
  await writeArtistSupport(store,"answer","curator",{id:second.id,reply:"private"});
  assert.equal((await readArtistSupport(store,"feedback","member")).requests.find(item => item.id === second.id).reply,"private");
  await expectCode(writeArtistSupport(store,"answer","curator",{id:second.id,reply:"other"}), "not_pending");
});
test("Open Table is deliberately published, free for artist accounts, and decisions stay private", async () => {
  const { store, rows } = fixture();
  const id = (await writeArtistSupport(store,"save_table","curator",draft,start)).id;
  assert.deepEqual(await readArtistSupport(store,"tables","",undefined,start),{events:[]});
  const app = {eventId:id, story:"private story", question:"private question"};
  await expectCode(writeArtistSupport(store,"apply","another",app,start),"closed");
  await writeArtistSupport(store,"table_state","curator",{id,state:"publish"},start);
  assert.equal((await readArtistSupport(store,"tables","",undefined,start)).events[0].isOpen,true);
  await expectCode(writeArtistSupport(store,"apply","gallery",app,start),"not_artist");
  await writeArtistSupport(store,"apply","another",app,start);
  await writeArtistSupport(store,"apply","member",app,start);
  await expectCode(writeArtistSupport(store,"apply","member",app,start),"applied");
  await expectCode(writeArtistSupport(store,"apply","member",app,new Date("2026-12-21T09:00:00Z")),"closed");
  await expectCode(readArtistSupport(store,"review","member",id,start),"staff");
  const review = await readArtistSupport(store,"review","curator",id,start);
  const chosen = review.applications.find(x => x.id.endsWith("__another"));
  const unchosen = review.applications.find(x => x.id.endsWith("__member"));
  const choose = id => writeArtistSupport(store,"decision","curator",{id,status:"selected",reply:"private result"},start);
  await choose(chosen.id);
  await expectCode(choose(unchosen.id),"capacity");
  const publicList = JSON.stringify(await readArtistSupport(store,"tables","",undefined,start));
  assert.doesNotMatch(publicList,/private|selectedCount|curator|artistName|published/);
  const mine = await readArtistSupport(store,"applications","member",undefined,start);
  assert.equal(mine.applications.length,1);
  assert.equal(mine.applications[0].reply,"");
  assert.equal(rows.get("credit_wallets/member").balance,7);
  assert.equal((await readArtistSupport(store,"feedback","member",undefined,start)).requests.length,0);
  await writeArtistSupport(store,"table_state","curator",{id,state:"close"},start);
  assert.equal((await readArtistSupport(store,"tables","",undefined,start)).events[0].isOpen,false);
  await writeArtistSupport(store,"table_state","curator",{id,state:"hide"},start);
  assert.deepEqual(await readArtistSupport(store,"tables","",undefined,start),{events:[]});
  assert.equal((await readArtistSupport(store,"applications","another",undefined,start)).applications[0].reply,"private result");
});
