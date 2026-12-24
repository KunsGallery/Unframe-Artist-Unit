const { test } = require("node:test");
const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const ts = require("typescript");
function loadSource(path) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, require);
  return module.exports;
}
const { rooms, roomsFor, roomKinds, roomStyles, wallSize, matchPhoto, hang, boxIn, savedScene } = loadSource("app/room-preview/rooms.ts");
const { cropAround, sceneFormats } = loadSource("app/room-preview/scene-formats.ts");
const { emailStep, loginHref } = loadSource("app/login/login-destination.ts");
const room = (id) => rooms.find((item) => item.id === id);

test("the size on the wall is in centimetres and leaves out works that do not hang", () => {
  assert.deepEqual(wallSize({ sizeHeight: "91", sizeWidth: "116.8" }), { width: 116.8, height: 91 });
  assert.deepEqual(wallSize({ sizeHeight: "910", sizeWidth: "600", sizeUnit: "mm" }), { width: 60, height: 91 });
  for (const work of [{}, { sizeHeight: "91" }, { sizeHeight: "a", sizeWidth: "3" }, { sizeHeight: "91", sizeWidth: "60", frame: "none" }, { sizeHeight: "91", sizeWidth: "60", sizeDepth: "45" }]) assert.equal(wallSize(work), null);
});

test("the photo is never stretched and a wrong shape is refused", () => {
  const near = matchPhoto({ width: 100, height: 50 }, 1.9);
  assert.ok(near.width <= 100 && near.height <= 50.01 && Math.abs(near.width / near.height - 1.9) < 1e-9);
  assert.deepEqual(matchPhoto({ width: 50, height: 100 }, 2), { width: 100, height: 50 });
  assert.equal(matchPhoto({ width: 100, height: 50 }, 1), null);
  assert.equal(matchPhoto({ width: 100, height: 50 }, NaN), null);
});

test("a work is drawn at the same scale as the room", () => {
  for (const item of rooms) {
    const size = { width: 45, height: 30 }, hanging = hang(item, size), box = boxIn(hanging, size);
    assert.ok(Math.abs(box.width * item.width - 45) < 1e-9 && Math.abs(box.height * item.height - 30) < 1e-9);
    // The pictures are 3:2 or 4:5, so a centimetre is equally long both ways.
    assert.ok([1.5, .8].includes(item.width / item.height), `${item.id} is 3:2 or 4:5`);
    if (item.light) assert.ok(existsSync(`public/assets/rooms/${item.id}-light.webp`), `${item.id} has its light map`);
    if (item.front) assert.ok(existsSync(`public/assets/rooms/${item.id}-front.webp`), `${item.id} has its cut-out`);
    assert.ok(box.left > 0 && box.top > 0 && box.left + box.width < 1);
    const bottom = (1 - box.top - box.height) * item.height - item.floor;
    assert.ok(bottom >= item.spots[0].top, `${item.id} hangs clear of the furniture`);
    assert.ok(existsSync(`public/assets/rooms/${item.id}.webp`));
  }
});

test("height stays on the wall and large works only get large rooms", () => {
  const size = { width: 116.8, height: 91 };
  assert.equal(hang(room("living"), size, 9999).center, hang(room("living"), size).max);
  assert.equal(hang(room("living"), size, -5).center, hang(room("living"), size).min);
  assert.ok(Number.isFinite(hang(room("living"), size, NaN).center));
  assert.equal(hang(room("hanok"), { width: 250, height: 91 }), null);
  const large = { width: 400, height: 260 };
  assert.deepEqual(rooms.filter((item) => hang(item, large)).map((item) => item.id), ["gallery", "concrete", "hall", "lobby", "warehouse"]);
  assert.equal(rooms.some((item) => hang(item, { width: 1200, height: 300 })), false);
});

test("a work never reaches past the ceiling or a beam", () => {
  for (const item of rooms) {
    const size = { width: 40, height: 50 }, hanging = hang(item, size, 9999);
    assert.ok(hanging, `${item.id} takes a 40 by 50 cm work`);
    assert.ok(hanging.center + size.height / 2 <= item.ceiling, `${item.id} stays under its ceiling`);
    assert.ok(item.ceiling <= item.height - item.floor);
  }
});

test("the member rooms open only with a membership", () => {
  const free = roomsFor(false).map((item) => item.id), all = roomsFor(true).map((item) => item.id);
  assert.deepEqual(free, ["apartment", "entry", "v-concrete", "v-linen", "v-gallery"]);
  assert.deepEqual(all, rooms.map((item) => item.id));
  assert.ok(all.includes("hanok") && all.includes("hall"));
  // The membership table names how many rooms only members get.
  const plan = readFileSync("app/membership-plan.ts", "utf8");
  assert.ok(plan.includes(`멤버 전용 ${all.length - free.length}곳`) && plan.includes(`${all.length - free.length} more rooms`));
});

test("every room has a known kind and style, and every filter has a room", () => {
  const kinds = new Set(roomKinds.map((item) => item.id)), styles = new Set(roomStyles.map((item) => item.id));
  assert.equal(new Set(rooms.map((item) => item.id)).size, rooms.length);
  for (const item of rooms) assert.ok(kinds.has(item.kind) && styles.has(item.style), item.id);
  for (const kind of kinds) assert.ok(rooms.some((item) => item.kind === kind), `a room for ${kind}`);
  for (const style of styles) assert.ok(rooms.some((item) => item.style === style), `a room in ${style}`);
});

test("a social size keeps the work whole and inside the picture", () => {
  const picture = { width: 1800, height: 1200 };
  for (const format of sceneFormats.filter((item) => item.width)) {
    const ratio = format.width / (format.height - Math.round(format.width * .075));
    const work = { x: 1400, y: 300, width: 200, height: 160 };
    const crop = cropAround(picture, work, ratio);
    assert.ok(crop, `${format.id} fits a small work near the edge`);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= 1800 + 1e-9 && crop.y + crop.height <= 1200 + 1e-9);
    assert.ok(Math.abs(crop.width / crop.height - ratio) < 1e-9);
    assert.ok(work.x >= crop.x && work.x + work.width <= crop.x + crop.width);
  }
  assert.equal(cropAround(picture, { x: 100, y: 200, width: 1600, height: 500 }, 9 / 16), null);
  assert.equal(cropAround(picture, { x: 0, y: 0, width: 10, height: 10 }, NaN), null);
});

test("a saved scene from the database is checked", () => {
  assert.deepEqual(savedScene({ room: "living", center: 150, extra: 1 }), { room: "living", center: 150 });
  for (const bad of [null, undefined, "living", { room: "x", center: 1 }, { room: "living" }, { room: "living", center: "150" }]) assert.equal(savedScene(bad), null);
});

test("the extra email step keeps the entry and drops unknown values", () => {
  assert.equal(emailStep("portfolio", "artist"), "/login/email?intent=portfolio&role=artist");
  assert.equal(loginHref("//evil.example", "x"), "/login");
});
