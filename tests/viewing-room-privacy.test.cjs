const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const ts = require("typescript");

function load(path, mocks = {}) {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", compiled)(module, module.exports, path => Object.hasOwn(mocks, path) ? mocks[path] : require(path));
  return module.exports;
}
const room = load("app/viewing/viewing-room-model.ts");
const media = load("app/server/viewing-room-media.ts", {
  "../viewing/viewing-room-model": room, "./public-firestore": { documentsUrl: () => null },
});
const owner = "fixture-owner";
const another = "fixture-another";
const name = `uau-viewing/${media.privateMediaOwnerHash(owner)}/9bf08b12-b00b-48a9-a309-9a23d40c166c.png`;
const base = { ownerUid: owner, artistSlug: "sample-artist", artistName: "Artist", title: "First", intro: "Invite", works: [] };
const privateWork = { id: "sample", title: "Private work", imageUrl: "https://example.test/old.jpg", privateAssetKey: name };
const png = Buffer.from("89504e470d0a1a0a0100000000", "hex");

test("ordinary edits preserve concurrently closed link and first-created input has no implicit link state", () => {
  const content = room.roomContentForSave({ ...base, active: true, works: [privateWork] });
  assert.equal(Object.hasOwn(content, "active"), false);
  assert.equal(Object.hasOwn(content, "ownerUid"), false);
  assert.equal(({ active: false, ...content }).active, false);
  assert.equal(room.roomContentForSave({ ...base, title: "", works: [privateWork] }), null);
});

test("old invitation IDs and public work URLs are preserved; a private reference cannot fall back", () => {
  const current = room.readViewingRoom("older-invitation-1", { ...base, active: true, works: [
    { id: "older", title: "Original", imageUrl: "https://example.test/old.jpg" },
    privateWork,
    { ...privateWork, id: "invalid", privateAssetKey: "unsafe" },
    { id: "scheme", title: "Script scheme", imageUrl: "data:text/html,meta" },
  ] });
  assert.equal(current.id, "older-invitation-1");
  assert.deepEqual(current.works.map(work => [work.id, work.imageUrl, work.privateAssetKey]), [
    ["older", "https://example.test/old.jpg", undefined], ["sample", undefined, name],
  ]);
  assert.equal(room.guestRoomAsset(current, "sample").key, name);
  assert.equal(room.guestRoomAsset({ ...current, active: false }, "sample"), null);
  assert.equal(room.guestRoomAsset(current, "older"), null);
  assert.equal(room.guestRoomAsset(current, "unknown"), null);
  assert.equal(media.ownerOwnsPrivateKey(another, name), null);
  assert.equal(media.ownerOwnsPrivateKey(owner, name).key, name);
});

test("only the artist's already-public portfolio is offered on fail-closed rollout", () => {
  const profile = { ownerUid: owner, published: true, siteSections: ["works"], siteWorks: [
    { id: "main", title: "Published", imageUrl: "https://example.test/original.jpg", displayImageUrl: "https://example.test/preview.jpg", captionDraft: "not copied" },
  ] };
  assert.equal(room.publicPortfolioRoomImages(profile, owner)[0].imageUrl, "https://example.test/preview.jpg");
  assert.equal(Object.hasOwn(room.publicPortfolioRoomImages(profile, owner)[0], "captionDraft"), false);
  assert.deepEqual(room.publicPortfolioRoomImages(profile, another), []);
  assert.deepEqual(room.publicPortfolioRoomImages({ ...profile, published: false }, owner), []);
  assert.deepEqual(room.publicPortfolioRoomImages({ ...profile, siteSections: ["about"] }, owner), []);
  assert.deepEqual(room.publicPortfolioRoomImages({ ...profile, isDemonstration: true }, owner), []);
});

test("a tab draft can keep unfinished work and private references, never legacy URLs or raw bytes", () => {
  const draft = room.readRoomDraft({ ...base, active: true, works: [
    { id: "first", title: "", year: "2027", imageUrl: "https://example.test/legacy", imageBytes: "data:" },
    { ...privateWork, id: "private" },
  ] });
  assert.equal(draft.works[0].title, "");
  assert.equal(Object.hasOwn(draft, "active"), false);
  assert.equal(Object.hasOwn(draft.works[0], "imageBytes"), false);
  assert.equal(Object.hasOwn(draft.works[0], "imageUrl"), false);
  assert.equal(draft.works[1].privateAssetKey, name);
});

test("the private transport rejects missing secrets and any reuse of the public bucket / key", () => {
  const settings = {
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), R2_BUCKET_NAME: "public-media", R2_ACCESS_KEY_ID: "public",
    R2_VIEWING_PRIVATE_BUCKET: "private-media", R2_VIEWING_ACCESS_KEY_ID: "private",
    R2_VIEWING_SECRET_ACCESS_KEY: "test-private", R2_VIEWING_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  };
  assert.equal(media.privateMediaSettings({}), null);
  assert.equal(media.privateMediaSettings({ ...settings, R2_VIEWING_ENCRYPTION_KEY: "" }), null);
  assert.equal(media.privateMediaSettings({ ...settings, R2_VIEWING_PRIVATE_BUCKET: "public-media" }), null);
  assert.equal(media.privateMediaSettings({ ...settings, R2_VIEWING_ACCESS_KEY_ID: "public" }), null);
  assert.equal(media.privateMediaSettings(settings).bucket, "private-media");
});

test("image channel authenticates encrypted bytes to their object and accepts only safe image types", () => {
  const key = randomBytes(32);
  const a = media.sealRoomImage(png, name, key);
  const b = media.sealRoomImage(png, name, key);
  assert.equal(media.sniffRoomImage(png), "png");
  assert.equal(media.sniffRoomImage(Buffer.from("<svg><script>")), null);
  assert.deepEqual(media.openRoomImage(a, name, key), png);
  assert.notDeepEqual(a, b);
  assert.equal(a.includes(png), false);
  assert.throws(() => media.openRoomImage(a, name.replace(".png",".jpg"), key));
  assert.throws(() => media.openRoomImage(a, name, randomBytes(32)));
  a[a.length - 1] ^= 1;
  assert.throws(() => media.openRoomImage(a, name, key));
});

function response() {
  return {
    headers: {}, statusCode: 0,
    setHeader(key, value) { this.headers[key] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    end() { return this; }, send(body) { this.body = body; return this; },
    json(body) { this.body = body; return this; },
  };
}
test("the guest image API checks current room/attachment every time, never a raw object key", async () => {
  let visible = true, reads = 0;
  const handler = load("pages/api/viewing-room/image.ts", {
    "../../../app/server/firebase-token": { verifyFirebaseIdToken: async () => ({ uid: owner }) },
    "../../../app/server/viewing-room-media": {
      privateMediaSettings: () => ({}), ownerOwnsPrivateKey: media.ownerOwnsPrivateKey,
      readActiveRoomAnonymous: async id => { reads++; return room.readViewingRoom(id, { ...base, active: visible, works: [privateWork] }); },
      loadRoomImage: async () => png,
    },
    "../../../app/viewing/viewing-room-model": room,
  }).default;
  const open = response(), closed = response(), raw = response();
  const request = { method: "GET", headers: {}, query: { room: "original-token", work: "sample" } };
  await handler(request, open);
  assert.equal(open.statusCode, 200);
  assert.equal(open.headers["Cache-Control"], "private, no-store, max-age=0");
  assert.equal(open.headers["Referrer-Policy"], "no-referrer");
  assert.deepEqual(open.body, png);
  visible = false;
  await handler(request, closed);
  assert.equal(closed.statusCode, 404);
  assert.equal(reads, 2);
  await handler({ method: "GET", headers: {}, query: { own: name } }, raw);
  assert.equal(raw.statusCode, 404);
});

test("missing private configuration disables upload before file reads or object writes", async () => {
  const handler = load("pages/api/viewing-room/upload.ts", {
    "../../../app/server/firebase-token": { verifyFirebaseIdToken: () => { throw new Error("not expected"); } },
    "../../../app/server/viewing-room-media": { privateMediaSettings: () => null, saveRoomImage: () => { throw new Error("not expected"); } },
    "../../../app/viewing/viewing-room-model": room,
  }).default;
  const get = response(), post = response();
  await handler({ method: "GET", headers: {} }, get);
  await handler({ method: "POST", headers: {} }, post);
  assert.equal(get.body.available, false);
  assert.equal(post.statusCode, 503);
  assert.equal(post.body.error, "private-storage-unavailable");
});

test("configured uploads require an eligible owner and enforce actual streamed image bytes", async () => {
  let writes = 0;
  const prev = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo-viewing";
  try {
    const handler = load("pages/api/viewing-room/upload.ts", {
      "../../../app/server/firebase-token": { verifyFirebaseIdToken: async () => ({ uid: owner }) },
      "../../../app/server/viewing-room-media": {
        privateMediaSettings: () => ({}), sniffRoomImage: media.sniffRoomImage,
        ownsViewingArtistProfile: async (slug, uid, idToken) => slug === "owned-profile" && uid === owner && idToken === "fake",
        saveRoomImage: async (_settings, uid, bytes, ext) => {
          assert.equal(uid, owner); assert.equal(ext, "png"); assert.deepEqual(bytes, png); writes++; return name;
        },
      },
      "../../../app/viewing/viewing-room-model": room,
    }).default;
    const req = (artist, bytes, size) => ({
      method: "POST", query: { artist }, headers: {
        authorization: "Bearer fake", "content-type": "image/png",
        ...(size !== undefined ? { "content-length": size } : {}),
      },
      async *[Symbol.asyncIterator]() { yield bytes; },
    });
    const denied = response(), good = response(), wrongType = response(), oversized = response();
    await handler(req("not-owned", png), denied);
    await handler(req("owned-profile", png), good); // no Content-Length from a proxy
    await handler(req("owned-profile", Buffer.from("<svg onload='x'>")), wrongType);
    await handler(req("owned-profile", png, room.MAX_ROOM_IMAGE_BYTES + 1), oversized);
    assert.deepEqual([denied.statusCode, good.statusCode, wrongType.statusCode, oversized.statusCode], [403, 201, 415, 413]);
    assert.deepEqual(good.body, { key: name });
    assert.equal(writes, 1);
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    else process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = prev;
  }
});
