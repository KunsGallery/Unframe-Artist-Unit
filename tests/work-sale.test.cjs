const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
function load(file, requires = {}) {
  const src = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "require", src)(m, m.exports, (id) => requires[id] || require(id));
  return m.exports;
}
const seal = load("app/membership-seal.ts");
const sale = load("app/work-sale.ts", { "./membership-seal": seal });
const captions = load("app/artist/work-caption-draft.ts", { "./artist-intake": load("app/artist/artist-intake.ts") });

const work = { id: "w1", title: "Blue Room", imageUrl: "https://a/1.jpg", salePrice: 1200000, saleRequested: true };
const decision = { ownerUid: "u1", workId: "w1", status: "confirmed", price: 1200000, title: "Blue Room", imageUrl: "https://a/1.jpg" };

test("price input keeps digits only and shows commas", () => {
  assert.equal(sale.parsePrice("1,200,000원"), 1200000);
  assert.equal(sale.parsePrice(""), undefined);
  assert.equal(sale.parsePrice("0"), undefined);
  assert.equal(sale.parsePrice("99999999999999"), sale.maxSalePrice);
  assert.equal(sale.formatPrice(1200000), "1,200,000");
  assert.equal(sale.formatPrice(undefined), "");
});

test("a request needs a price, and clearing the price withdraws it", () => {
  assert.deepEqual(sale.pricePatch(""), { salePrice: undefined, saleRequested: false });
  assert.deepEqual(sale.pricePatch("5000"), { salePrice: 5000 });
  assert.equal(sale.saleState({ ...work, salePrice: undefined }), "none");
  assert.equal(sale.saleState({ ...work, saleRequested: false }, decision), "none");
  for (const saleStatus of ["sold", "not-for-sale"]) assert.equal(sale.saleState({ ...work, saleStatus }, decision), "none");
});

test("a decision counts only for the price, title and image the admin saw", () => {
  assert.equal(sale.saleState(work), "requested");
  assert.equal(sale.saleState(work, decision), "confirmed");
  assert.equal(sale.saleState(work, { ...decision, status: "returned" }), "returned");
  for (const change of [{ salePrice: 900000 }, { title: "Other" }, { imageUrl: "https://a/2.jpg" }]) assert.equal(sale.saleState({ ...work, ...change }, decision), "requested");
});

test("the admin list holds requested works of paying artists only", () => {
  const users = [
    { id: "u1", accountType: "artist", publicSlug: "one", artistName: "One", siteWorks: [work, { id: "w2", title: "No price" }] },
    { id: "u2", accountType: "artist", publicSlug: "two", siteWorks: [work] },
    { id: "u3", accountType: "artist", publicSlug: "one", siteWorks: [work] },
    { id: "u4", accountType: "artist", siteWorks: "broken" },
  ];
  const profiles = [{ id: "one", ownerUid: "u1", membership: { tier: "member" } }, { id: "two", ownerUid: "u2" }];
  const rows = sale.saleRows(users, profiles, []);
  assert.deepEqual(rows.map((row) => [row.ownerUid, row.work.id, row.state, row.artistName]), [["u1", "w1", "requested", "One"]]);
  assert.equal(sale.saleRows(users, profiles, [decision])[0].state, "confirmed");
  assert.equal(sale.saleRows(users, [{ id: "one", ownerUid: "u1", membership: { tier: "member", expiresAt: "2020-01-01" } }], []).length, 0);
});

test("price and request never reach the public page but stay in the private copy", () => {
  const [open] = captions.omitPrivateWorkCaptions([work]);
  assert.deepEqual(open, { id: "w1", title: "Blue Room", imageUrl: "https://a/1.jpg" });
  assert.deepEqual(captions.preservePrivateWorkCaptions([work], []), [work]);
});
