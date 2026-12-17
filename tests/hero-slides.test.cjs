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
const { buildHeroSlides, pickSlide, pickSlugs, choosePicks } = loadSource("app/hero-slides.ts");

const month = "2026-12";
const artist = (slug, extra = {}) => ({ slug, displayName: slug, artistName: `Artist ${slug}`, published: true, editorPicks: [month], basedInCity: "Seoul", siteWorks: [{ id: `${slug}-1`, title: `Work ${slug}`, imageUrl: `https://a/${slug}.jpg` }], ...extra });
const work = { href: "/works/z~1", title: "Featured", artistName: "Z", artistSlug: "z", image: { src: "https://a/z.jpg", label: "Featured" } };

test("a month with no pick has no pick frame", () => {
  const slides = buildHeroSlides({ picks: [], month, work });
  assert.deepEqual(slides.map((slide) => slide.kind), ["work", "intro"]);
  assert.deepEqual(buildHeroSlides({ picks: [], month, work: null }).map((slide) => slide.kind), ["intro"]);
});

test("this month's picks come first, then the work and the introduction", () => {
  const slides = buildHeroSlides({ picks: [artist("a")], month, work });
  assert.deepEqual(slides.map((slide) => slide.kind), ["pick", "work", "intro"]);
  assert.equal(slides[0].artistName, "Artist a");
  assert.equal(slides[0].workTitle, "Work a");
  assert.equal(slides[0].month, month);
});

test("unpublished, demonstration, last month's or picture-less artists are left out", () => {
  const slides = buildHeroSlides({ picks: [
    artist("hidden", { published: false }),
    artist("demo", { isDemonstration: true }),
    artist("old", { editorPicks: ["2026-11"] }),
    artist("bare", { siteWorks: [] }),
    artist("cover", { siteWorks: [], siteCoverImageUrl: "https://a/cover.jpg" }),
  ], month, work: null });
  assert.deepEqual(slides.filter((slide) => slide.kind === "pick").map((slide) => slide.slug), ["cover"]);
});

test("at most two pick frames, chosen fairly when there are more", () => {
  const picks = ["a", "b", "c", "d"].map((slug) => artist(slug));
  const slides = buildHeroSlides({ picks, month, work, random: () => 0 });
  assert.equal(slides.filter((slide) => slide.kind === "pick").length, 2);
  assert.ok(slides.length <= 8);
  assert.deepEqual(choosePicks([1, 2], () => 0), [1, 2]);
});

test("the featured work is not shown again when its artist is a pick", () => {
  const slides = buildHeroSlides({ picks: [artist("z")], month, work });
  assert.deepEqual(slides.map((slide) => slide.kind), ["pick", "intro"]);
});

test("pick ledger slugs are cleaned", () => {
  assert.deepEqual(pickSlugs({ slugs: ["a", "a", "", 3, "b"] }), ["a", "b"]);
  assert.deepEqual(pickSlugs(null), []);
  assert.equal(pickSlide(artist("x", { artistName: "", displayName: "" }), month), null);
});

const { challengeSlides, studioSlides } = loadSource("app/hero-slides.ts");
const challengeDraw = { period: "2026-12", theme: "빛", winners: ["c1", "c2", "c3"].map((slug) => ({ uid: slug, slug, name: `Artist ${slug}`, title: `Light ${slug}`, imageUrl: `https://a/${slug}.jpg` })) };
const studioDraw = { period: "2026-12-14", winners: [{ uid: "s1", slug: "s1", name: "Artist s1", title: "Process", imageUrl: "https://a/s1.jpg", video: true, postId: "p1" }, { uid: "s2", slug: "s2", name: "Artist s2", imageUrl: "javascript:alert(1)" }] };

test("drawn challenge and studio artists join the cover, and the introduction always stays", () => {
  const slides = buildHeroSlides({ picks: [artist("a"), artist("b")], month, work, challenge: challengeSlides(challengeDraw), studio: studioSlides(studioDraw) });
  assert.deepEqual(slides.map((slide) => slide.kind), ["pick", "pick", "challenge", "challenge", "challenge", "studio", "work", "intro"]);
  assert.equal(slides[2].theme, "빛");
  assert.equal(slides[5].video, true);
  assert.equal(studioSlides(studioDraw).length, 1, "a non-https picture is left out");
});

test("with a full cover the featured work gives way to the introduction", () => {
  const studio = studioSlides({ ...studioDraw, winners: [studioDraw.winners[0], { ...studioDraw.winners[0], slug: "s3", postId: "p3" }] });
  const slides = buildHeroSlides({ picks: [artist("a"), artist("b")], month, work, challenge: challengeSlides(challengeDraw), studio });
  assert.equal(slides.length, 8);
  assert.equal(slides.at(-1).kind, "intro");
  assert.ok(!slides.some((slide) => slide.kind === "work"));
  assert.deepEqual(challengeSlides({ period: "bad", winners: challengeDraw.winners }), []);
});
