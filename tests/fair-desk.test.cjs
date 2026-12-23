const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");

const source = ts.transpileModule(readFileSync("app/fair-desk/model.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function("module", "exports", "require", source)(mod, mod.exports, require);
const m = mod.exports;

const desk = { ...m.emptyDesk("seoul-small-fair", "org"), title: { ko: "서울 작은 아트페어", en: "Seoul Small Art Fair" } };
const gallery = { ...m.emptyGallery, nameKo: "언프레임", nameEn: "UNFRAME", contactName: "담당", contactEmail: "g@example.com" };

test("fair addresses are short, lower-case and safe", () => {
  assert.equal(m.fairIdFrom("Seoul Small Art Fair 2027!"), "seoul-small-art-fair-2027");
  assert.equal(m.validFairId("ab"), false);
  assert.equal(m.validFairId("seoul-fair"), true);
  assert.equal(m.validFairId("-seoul"), false);
});

test("a desk needs a name, sane dates and a closing day before it opens applications", () => {
  assert.deepEqual(m.deskProblems(desk), []);
  assert.ok(m.deskProblems({ ...desk, title: { ko: "", en: "" } }).includes("title"));
  assert.ok(m.deskProblems({ ...desk, startDate: "2027-05-02", endDate: "2027-05-01" }).includes("dates"));
  assert.ok(m.deskProblems({ ...desk, applicationsOpen: true }).includes("closes"));
  assert.ok(m.deskProblems({ ...desk, rulesUrl: "http://x" }).includes("rules"));
  assert.deepEqual(m.cleanEmails("A@x.com, a@x.com\nbad b@y.org"), ["a@x.com", "b@y.org"]);
});

test("applications close at midnight Korea time on the last day", () => {
  const open = { published: true, applicationsOpen: true, applyCloses: "2027-03-31" };
  assert.equal(m.applicationsAccepting(open, new Date("2027-03-31T14:59:00Z")), true);
  assert.equal(m.applicationsAccepting(open, new Date("2027-03-31T15:01:00Z")), false);
  assert.equal(m.applicationsAccepting({ ...open, published: false }, new Date("2027-03-01T00:00:00Z")), false);
});

test("application and booth checks name what is missing", () => {
  const app = { ...m.newApplication("seoul-small-fair", "gal", gallery), boothTypeId: "a" };
  assert.deepEqual(m.applicationProblems(app, desk), []);
  assert.ok(m.applicationProblems({ ...app, boothTypeId: "zz" }, desk).includes("booth"));
  assert.deepEqual(m.exhibitProblems(app), ["artists", "works"]);
  const artist = { id: "a1", nameKo: "가나", nameEn: "Gana", profileSlug: "" };
  const work = { id: "w1", artistId: "a1", titleKo: "제목", titleEn: "Title", year: "2026", mediumKo: "", mediumEn: "", height: "60", width: "45", depth: "", unit: "cm", imageUrl: "https://cdn.example.com/a.jpg", priceDisplay: "price", price: "3,000,000", currency: "KRW" };
  assert.deepEqual(m.exhibitProblems({ artists: [artist], works: [work] }), []);
  assert.ok(m.exhibitProblems({ artists: [artist], works: [{ ...work, price: "문의" }] }).includes("prices"));
});

test("the public copy keeps prices only where the gallery chose to show them", () => {
  const artist = { id: "a1", nameKo: "가나", nameEn: "Gana", profileSlug: "" };
  const base = { id: "w1", artistId: "a1", titleKo: "제목", titleEn: "Title", year: "2026", mediumKo: "", mediumEn: "", height: "60", width: "45", depth: "", unit: "cm", imageUrl: "https://cdn.example.com/a.jpg", price: "3000000", currency: "KRW" };
  const app = { ...m.newApplication("f", "gal", gallery), status: "confirmed", exhibitStatus: "submitted", boothNumber: "A-1", artists: [artist], works: [{ ...base, priceDisplay: "price" }, { ...base, id: "w2", priceDisplay: "hidden" }, { ...base, id: "w3", priceDisplay: "sold" }] };
  const pub = m.publicExhibitor(app);
  assert.equal(pub.works[0].priceLabel, "₩3,000,000");
  assert.equal(pub.works[1].priceLabel, "");
  assert.equal(pub.works[1].status, "none");
  assert.equal(pub.works[2].status, "sold");
  assert.ok(pub.works.every(work => !("price" in work)));
  assert.equal("contactEmail" in pub.gallery, false);
  assert.equal(m.readyToPublish(app), true);
});

test("spreadsheets open in Excel and can't run formulas", () => {
  const csv = m.toCsv([["a", "=SUM(1)", "콤마, 있음"]]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes(`"'=SUM(1)"`));
  assert.ok(csv.includes(`"콤마, 있음"`));
});

test("the confirmation draft names the gallery, booth and fair", () => {
  const app = { ...m.newApplication("seoul-small-fair", "gal", gallery), boothTypeId: "a", boothNumber: "B-3" };
  const mail = m.confirmationMail(desk, app, "ko");
  assert.equal(mail.to, "g@example.com");
  assert.match(mail.subject, /서울 작은 아트페어/);
  assert.match(mail.body, /B-3/);
  assert.ok(m.mailtoLink(mail).startsWith("mailto:g%40example.com?subject="));
});

test("deadlines, the map and private sales add up", () => {
  const deadline = { id: "photos", kind: "custom", label: "사진", due: "2027-04-01" };
  const works = { id: "exhibits", kind: "exhibits", label: "작품", due: "" };
  const a = { ...m.newApplication("f", "a", gallery), status: "confirmed", boothNumber: "A-1", doneDeadlines: ["photos"], exhibitStatus: "submitted" };
  const b = { ...m.newApplication("f", "b", gallery), status: "confirmed", boothNumber: "A-9" };
  assert.deepEqual(m.missingFor([a, b], deadline).map(app => app.uid), ["b"]);
  assert.deepEqual(m.missingFor([a, b], works).map(app => app.uid), ["b"]);
  const mail = m.reminderMail({ ...desk, contactEmail: "fair@example.com" }, deadline, [b]);
  assert.equal(mail.bcc, "g@example.com");
  const map = { booths: [{ id: "1", number: "A-1", x: 0, y: 0, w: 5, h: 5 }, { id: "2", number: "A-2", x: 10, y: 0, w: 5, h: 5 }] };
  assert.equal(m.spotFor(map, " a-1 ").id, "1");
  assert.deepEqual(m.mapGaps(map, [a, b]), { empty: ["A-2"], unplaced: ["언프레임"] });
  assert.ok(m.deskProblems({ ...desk, booths: [map.booths[0], { ...map.booths[1], number: "A-1" }] }).includes("spots"));
  assert.deepEqual(m.parseWorkKey("uid123~w1"), { uid: "uid123", workId: "w1" });
  const totals = m.saleTotals([{ workId: "w1", status: "sold", amount: "1,000", note: "" }, { workId: "w2", status: "reserved", amount: "", note: "" }], [{ id: "w1", currency: "KRW" }]);
  assert.deepEqual(totals, { sold: 1, reserved: 1, totals: { KRW: 1000 } });
  assert.ok(m.inquiryProblems({ name: "", contact: "x", message: "y" }).includes("inquiry-name"));
});
