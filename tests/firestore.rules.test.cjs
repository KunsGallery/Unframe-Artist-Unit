const { readFile } = require("node:fs/promises");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } = require("firebase/firestore");

let testEnv;
test("banner settings remain owner-scoped for approved gallery and project operators", async () => {
  const db = testEnv.authenticatedContext("approved-professional").firestore();
  const other = testEnv.authenticatedContext("pending-professional").firestore();
  const banner = { enabled: true, placement: "hero", textKo: "모집 안내", textEn: "Open call", href: "https://example.com", speed: "normal", direction: "left" };
  await assertSucceeds(setDoc(doc(db, "galleries", "operator-space"), { name: "Space", ownerUid: "approved-professional", published: true, movingBanner: banner }));
  await assertSucceeds(updateDoc(doc(db, "galleries", "operator-space"), { movingBanner: { ...banner, enabled: false } }));
  await assertFails(updateDoc(doc(other, "galleries", "operator-space"), { movingBanner: banner }));
  await assertFails(updateDoc(doc(db, "galleries", "operator-space"), { ownerUid: "pending-professional" }));
  await assertSucceeds(setDoc(doc(db, "exhibitions", "operator-call"), { ownerUid: "approved-professional", galleryId: "operator-space", title: "Call", kind: "opencall", published: true, movingBanner: banner }));
  await assertFails(updateDoc(doc(other, "exhibitions", "operator-call"), { movingBanner: banner }));
});
const projectId = "demo-uau-rules-tests";
test("artists can save their own banner without editing another artist", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "public_profiles", "owner-profile"), { slug: "owner-profile" });
  });
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const other = testEnv.authenticatedContext("pending-professional").firestore();
  const movingBanner = { enabled: true, placement: "works", textKo: "작가의 문장", textEn: "Artist message", href: "", speed: "slow", direction: "left" };
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { movingBanner }));
  await assertSucceeds(updateDoc(doc(owner, "public_profiles", "owner-profile"), { movingBanner }));
  await assertFails(updateDoc(doc(other, "public_profiles", "owner-profile"), { movingBanner }));
});

before(async () => {
  const rules = await readFile("firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { host: "127.0.0.1", port: 8080, rules },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await setDoc(doc(firestore, "admins", "editor"), { role: "editor", active: true });
    await setDoc(doc(firestore, "admins", "reviewer"), { role: "moderator", active: true });
    await setDoc(doc(firestore, "admins", "super"), { role: "super_admin", active: true });
    await setDoc(doc(firestore, "users", "owner"), {
      email: "owner@example.com",
      displayName: "Owner",
      accountType: "artist",
      accessStatus: "open",
      verificationStatus: "approved",
      foundingNumber: 1,
    });
    await setDoc(doc(firestore, "users", "approved-professional"), {
      email: "curator@example.com",
      displayName: "Curator",
      accountType: "curator",
      accessStatus: "approved",
    });
    await setDoc(doc(firestore, "users", "pending-professional"), {
      email: "pending@example.com",
      displayName: "Pending",
      accountType: "gallery",
      accessStatus: "pending",
    });
    await setDoc(doc(firestore, "exhibitions", "owned-exhibition"), {
      ownerUid: "owner",
      galleryId: "space",
      title: "Draft",
      published: false,
    });
    await setDoc(doc(firestore, "public_profiles", "owner-profile"), { ownerUid: "owner", published: true });
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test("users can create and edit ordinary profile fields but cannot self-approve", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const newUser = testEnv.authenticatedContext("new-user", { email: "new@example.com" }).firestore();
  await assertSucceeds(setDoc(doc(newUser, "users", "new-user"), {
    email: "new@example.com",
    displayName: "New",
    accountType: "artist",
    accessStatus: "open",
    createdAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { displayName: "Updated" }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { cvSettings: { nameEn: "Owner", birthYear: "1990", font: "sans" } }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { verificationStatus: "rejected" }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { foundingNumber: 2 }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { accessStatus: "approved" }));
});

test("a role is chosen once; later changes are only requested and an admin decides", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const fresh = testEnv.authenticatedContext("fresh", { email: "fresh@example.com" }).firestore();
  const reviewer = testEnv.authenticatedContext("super").firestore();
  const own = doc(owner, "users", "owner");
  await assertFails(updateDoc(own, { accountType: "gallery", accessStatus: "pending" }));
  await assertFails(updateDoc(own, { accountType: "collector", accessStatus: "open" }));
  await assertFails(updateDoc(own, { accountType: deleteField() }));
  await assertFails(updateDoc(own, { requestedAccountType: "super_admin" }));
  await assertSucceeds(updateDoc(own, { requestedAccountType: "gallery" }));
  await assertSucceeds(updateDoc(own, { accountType: "artist", displayName: "Still saves" }));
  await assertSucceeds(updateDoc(own, { requestedAccountType: deleteField() }));
  await assertSucceeds(updateDoc(own, { requestedAccountType: "gallery", roleRequestNote: "갤러리를 열었어요.", roleRequestedAt: serverTimestamp() }));
  await assertFails(updateDoc(own, { roleRequestedAt: new Date("2020-01-01") }));
  await assertFails(updateDoc(own, { roleRequestNote: "가".repeat(601) }));
  await assertFails(updateDoc(own, { roleRequestNote: 12 }));
  await assertSucceeds(updateDoc(own, { requestedAccountType: deleteField(), roleRequestNote: deleteField(), roleRequestedAt: deleteField() }));
  await assertSucceeds(updateDoc(doc(reviewer, "users", "owner"), { accountType: "gallery", accessStatus: "approved" }));
  await assertSucceeds(updateDoc(doc(reviewer, "public_profiles", "owner-profile"), { accountType: "gallery" }));
  await testEnv.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), "users", "fresh"), { email: "fresh@example.com" }));
  await assertFails(updateDoc(doc(fresh, "users", "fresh"), { accountType: "gallery", accessStatus: "approved" }));
  await assertSucceeds(updateDoc(doc(fresh, "users", "fresh"), { accountType: "gallery", accessStatus: "pending" }));
  await assertFails(updateDoc(doc(fresh, "users", "fresh"), { accountType: "artist", accessStatus: "open" }));
});

test("artists keep private wizard details but cannot mark themselves verified", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const reviewer = testEnv.authenticatedContext("super").firestore();
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { artistIntake: { legalNameKo: "한지우", birthYear: "1990", phone: "010-0000-0000", instagram: "jiwoo", verification: "pending" } }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { artistIntake: { legalNameKo: "한지우", verification: "overseas" } }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { artistIntake: { legalNameKo: "한지우", verification: "verified" } }));
  await assertSucceeds(updateDoc(doc(reviewer, "users", "owner"), { artistIntake: { legalNameKo: "한지우", verification: "verified" } }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { artistIntake: { legalNameKo: "한지우", verification: "verified", instagram: "jiwoo.studio" } }));
});

test("art fairs are readable by anyone and written by reviewers only", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const reviewer = testEnv.authenticatedContext("super").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(owner, "art_fairs", "new-fair"), { ko: "새 페어", en: "New Fair" }));
  await assertSucceeds(setDoc(doc(reviewer, "art_fairs", "new-fair"), { ko: "새 페어", en: "New Fair" }));
  await assertSucceeds(getDoc(doc(visitor, "art_fairs", "new-fair")));
});

test("only a super admin can change the administrator registry", async () => {
  const editor = testEnv.authenticatedContext("editor").firestore();
  const superAdmin = testEnv.authenticatedContext("super").firestore();
  await assertFails(setDoc(doc(editor, "admins", "new-admin"), { role: "super_admin", active: true }));
  await assertSucceeds(setDoc(doc(superAdmin, "admins", "new-admin"), { role: "editor", active: true }));
});

test("exhibition ownership cannot be transferred by its owner", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const stranger = testEnv.authenticatedContext("stranger", { email: "stranger@example.com" }).firestore();
  await assertFails(updateDoc(doc(owner, "exhibitions", "owned-exhibition"), { ownerUid: "stranger" }));
  await assertFails(updateDoc(doc(stranger, "exhibitions", "owned-exhibition"), { title: "Stolen" }));
  await assertSucceeds(updateDoc(doc(owner, "exhibitions", "owned-exhibition"), { title: "Updated draft" }));
});

test("approved professional accounts can create briefs; pending accounts cannot", async () => {
  const approved = testEnv.authenticatedContext("approved-professional", { email: "curator@example.com" }).firestore();
  const pending = testEnv.authenticatedContext("pending-professional", { email: "pending@example.com" }).firestore();
  await assertSucceeds(setDoc(doc(approved, "curatorial_briefs", "brief-1"), { ownerUid: "approved-professional", title: "Open brief" }));
  await assertFails(setDoc(doc(pending, "curatorial_briefs", "brief-2"), { ownerUid: "pending-professional", title: "Not approved" }));
});

test("published profiles are public while private profiles remain owner-only", async () => {
  const stranger = testEnv.authenticatedContext("stranger").firestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "public_profiles", "public-artist"), { ownerUid: "owner", published: true });
    await setDoc(doc(context.firestore(), "public_profiles", "private-artist"), { ownerUid: "owner", published: false });
  });
  await assertSucceeds(getDoc(doc(stranger, "public_profiles", "public-artist")));
  await assertFails(getDoc(doc(stranger, "public_profiles", "private-artist")));
});

test("invitation viewing rooms are readable by link but not listable, and only the artist can manage them", async () => {
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const stranger = testEnv.authenticatedContext("stranger").firestore();
  const guest = testEnv.unauthenticatedContext().firestore();
  const roomRef = doc(owner, "private_viewing_rooms", "high-entropy-invitation-token");
  const room = {
    ownerUid: "owner",
    artistSlug: "owner-profile",
    artistName: "Owner",
    title: "Unpublished studies",
    intro: "For invited viewers",
    works: [{ id: "work-1", title: "Study", year: "2026", medium: "Oil", dimensions: "40 × 40 cm", imageUrl: "https://media.example/preview.jpg" }],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await assertSucceeds(setDoc(roomRef, room));
  await assertSucceeds(getDocs(query(collection(owner, "private_viewing_rooms"), where("ownerUid", "==", "owner"))));
  const superAdmin = testEnv.authenticatedContext("super").firestore();
  await assertSucceeds(getDocs(collection(superAdmin, "private_viewing_rooms")));
  await assertSucceeds(getDoc(doc(guest, "private_viewing_rooms", "high-entropy-invitation-token")));
  await assertFails(getDocs(query(collection(stranger, "private_viewing_rooms"), where("ownerUid", "==", "owner"))));
  await assertFails(updateDoc(doc(stranger, "private_viewing_rooms", "high-entropy-invitation-token"), { title: "Changed" }));
  await assertSucceeds(updateDoc(roomRef, { active: false }));
  await assertFails(getDoc(doc(guest, "private_viewing_rooms", "high-entropy-invitation-token")));
});

test("only reviewers can grant the paid membership seal", async () => {
  await testEnv.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), "public_profiles", "owner-profile"), { slug: "owner-profile" }));
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const superAdmin = testEnv.authenticatedContext("super").firestore();
  const membership = { tier: "member", startedAt: "2026-10-24", expiresAt: "2027-10-23" };
  await assertFails(updateDoc(doc(owner, "public_profiles", "owner-profile"), { membership }));
  await assertFails(setDoc(doc(owner, "public_profiles", "owner-new-page"), { ownerUid: "owner", slug: "owner-new-page", published: true, membership }));
  await assertSucceeds(updateDoc(doc(superAdmin, "public_profiles", "owner-profile"), { membership }));
  await assertSucceeds(updateDoc(doc(owner, "public_profiles", "owner-profile"), { displayName: "Still editable" }));
});


async function seedCommunity() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    await updateDoc(doc(firestore, "users", "owner"), { artistName: "한지우", publicSlug: "owner-profile" });
    await setDoc(doc(firestore, "users", "new-artist"), { email: "new@example.com", displayName: "New", accountType: "artist", accessStatus: "open", verificationStatus: "pending" });
    await setDoc(doc(firestore, "users", "second-artist"), { email: "second@example.com", displayName: "Second", accountType: "artist", accessStatus: "open", verificationStatus: "approved", publicSlug: "second" });
    await setDoc(doc(firestore, "users", "third-artist"), { email: "third@example.com", displayName: "Third", accountType: "artist", accessStatus: "open", verificationStatus: "approved" });
    const base = { authorUid: "owner", authorName: "한지우", authorSlug: "owner-profile", commentCount: 0, reportCount: 0, pinned: false, hidden: false, createdAt: new Date(), updatedAt: new Date() };
    await setDoc(doc(firestore, "community_posts", "seed-post"), { ...base, board: "note", title: "Seed", body: "Body" });
    await setDoc(doc(firestore, "community_posts", "seed-poll"), { ...base, board: "poll", title: "Pick", body: "Body", pollOptions: ["A", "B"] });
    await setDoc(doc(firestore, "community_posts", "hidden-post"), { ...base, board: "note", title: "Hidden", body: "Body", hidden: true });
  });
}

const newPost = (fields = {}) => ({ authorUid: "owner", authorName: "한지우", authorSlug: "owner-profile", board: "note", title: "Studio", body: "This week", commentCount: 0, reportCount: 0, pinned: false, hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...fields });

test("only artist accounts and admins can read the community", async () => {
  await seedCommunity();
  const artist = testEnv.authenticatedContext("new-artist").firestore();
  const gallery = testEnv.authenticatedContext("pending-professional").firestore();
  const curator = testEnv.authenticatedContext("approved-professional").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const admin = testEnv.authenticatedContext("reviewer").firestore();
  await assertSucceeds(getDoc(doc(artist, "community_posts", "seed-post")));
  await assertSucceeds(getDocs(query(collection(artist, "community_posts"), where("hidden", "==", false))));
  await assertFails(getDoc(doc(gallery, "community_posts", "seed-post")));
  await assertFails(getDoc(doc(curator, "community_posts", "seed-post")));
  await assertFails(getDoc(doc(visitor, "community_posts", "seed-post")));
  await assertFails(getDoc(doc(artist, "community_posts", "hidden-post")));
  await assertFails(getDocs(collection(artist, "community_posts")));
  await assertSucceeds(getDoc(doc(admin, "community_posts", "hidden-post")));
  await assertSucceeds(getDocs(collection(admin, "community_posts")));
});

test("reviewed artists post under their own name; others cannot", async () => {
  await seedCommunity();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const pending = testEnv.authenticatedContext("new-artist").firestore();
  const gallery = testEnv.authenticatedContext("pending-professional").firestore();
  const editor = testEnv.authenticatedContext("editor").firestore();
  await assertSucceeds(setDoc(doc(owner, "community_posts", "p1"), newPost()));
  await assertSucceeds(setDoc(doc(owner, "community_posts", "p2"), newPost({ authorName: "Owner" })));
  await assertFails(setDoc(doc(owner, "community_posts", "p3"), newPost({ authorName: "박서연" })));
  await assertFails(setDoc(doc(owner, "community_posts", "p4"), newPost({ authorSlug: "someone-else" })));
  await assertFails(setDoc(doc(owner, "community_posts", "p5"), newPost({ pinned: true })));
  await assertFails(setDoc(doc(owner, "community_posts", "p6"), newPost({ board: "notice" })));
  await assertFails(setDoc(doc(owner, "community_posts", "p7"), newPost({ board: "poll" })));
  await assertSucceeds(setDoc(doc(owner, "community_posts", "p8"), newPost({ board: "poll", pollOptions: ["A", "B", "C"] })));
  await assertFails(setDoc(doc(owner, "community_posts", "p9"), newPost({ title: "x".repeat(121) })));
  await assertFails(setDoc(doc(pending, "community_posts", "p10"), newPost({ authorUid: "new-artist", authorName: "New", authorSlug: "" })));
  await assertFails(setDoc(doc(gallery, "community_posts", "p11"), newPost({ authorUid: "pending-professional", authorName: "Pending", authorSlug: "" })));
  await assertSucceeds(setDoc(doc(editor, "community_posts", "n1"), newPost({ authorUid: "editor", authorName: "UNFRAME", authorSlug: "", board: "notice" })));
  await assertSucceeds(updateDoc(doc(owner, "community_posts", "p1"), { title: "Edited", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(owner, "community_posts", "p1"), { pinned: true }));
  await assertFails(updateDoc(doc(owner, "community_posts", "p1"), { hidden: false, reportCount: 0 }));
  await assertSucceeds(updateDoc(doc(editor, "community_posts", "p1"), { pinned: true }));
});

test("comments are written with the post's comment count, by reviewed artists only", async () => {
  await seedCommunity();
  const second = testEnv.authenticatedContext("second-artist").firestore();
  const pending = testEnv.authenticatedContext("new-artist").firestore();
  const comment = (fields = {}) => ({ postId: "seed-post", authorUid: "second-artist", authorName: "Second", authorSlug: "second", body: "Lovely", reportCount: 0, hidden: false, createdAt: serverTimestamp(), ...fields });
  const batch = writeBatch(second);
  batch.set(doc(second, "community_comments", "c1"), comment());
  batch.update(doc(second, "community_posts", "seed-post"), { commentCount: increment(1), lastCommentId: "c1" });
  await assertSucceeds(batch.commit());
  await assertFails(setDoc(doc(second, "community_comments", "c2"), comment()));
  await assertFails(updateDoc(doc(second, "community_posts", "seed-post"), { commentCount: increment(1), lastCommentId: "c1" }));
  const pendingBatch = writeBatch(pending);
  pendingBatch.set(doc(pending, "community_comments", "c3"), comment({ authorUid: "new-artist", authorName: "New", authorSlug: "" }));
  pendingBatch.update(doc(pending, "community_posts", "seed-post"), { commentCount: increment(1), lastCommentId: "c3" });
  await assertFails(pendingBatch.commit());
  const hiddenBatch = writeBatch(second);
  hiddenBatch.set(doc(second, "community_comments", "c4"), comment({ postId: "hidden-post" }));
  hiddenBatch.update(doc(second, "community_posts", "hidden-post"), { commentCount: increment(1), lastCommentId: "c4" });
  await assertFails(hiddenBatch.commit());
  await assertSucceeds(getDocs(query(collection(pending, "community_comments"), where("postId", "==", "seed-post"), where("hidden", "==", false))));
});

test("any artist votes once on a poll, within its options", async () => {
  await seedCommunity();
  const pending = testEnv.authenticatedContext("new-artist").firestore();
  const gallery = testEnv.authenticatedContext("pending-professional").firestore();
  const vote = (uid, option, postId = "seed-poll") => ({ postId, uid, option, createdAt: serverTimestamp() });
  await assertSucceeds(setDoc(doc(pending, "community_votes", "seed-poll_new-artist"), vote("new-artist", 1)));
  await assertFails(setDoc(doc(pending, "community_votes", "seed-poll_new-artist"), vote("new-artist", 0)));
  await assertSucceeds(deleteDoc(doc(pending, "community_votes", "seed-poll_new-artist")));
  await assertFails(setDoc(doc(pending, "community_votes", "seed-poll_new-artist"), vote("new-artist", 2)));
  await assertFails(setDoc(doc(pending, "community_votes", "seed-post_new-artist"), vote("new-artist", 0, "seed-post")));
  await assertFails(setDoc(doc(pending, "community_votes", "seed-poll_owner"), vote("owner", 0)));
  await assertFails(setDoc(doc(gallery, "community_votes", "seed-poll_pending-professional"), vote("pending-professional", 0)));
});

test("reports count once per artist and the third hides the post", async () => {
  await seedCommunity();
  const report = async (uid, fields = {}) => {
    const db = testEnv.authenticatedContext(uid).firestore();
    let snapshot;
    await testEnv.withSecurityRulesDisabled(async (context) => { snapshot = (await getDoc(doc(context.firestore(), "community_posts", "seed-post"))).data(); });
    const nextCount = snapshot.reportCount + 1;
    const batch = writeBatch(db);
    batch.set(doc(db, "community_reports", `seed-post_${uid}`), { targetType: "post", targetId: "seed-post", reporterUid: uid, reason: "", createdAt: serverTimestamp() });
    batch.update(doc(db, "community_posts", "seed-post"), { reportCount: nextCount, hidden: snapshot.hidden || nextCount >= 3, ...fields });
    return batch.commit();
  };
  await assertSucceeds(report("owner"));
  await assertFails(report("owner"));
  await assertFails(report("new-artist"));
  await assertFails(report("second-artist", { hidden: false, title: "x" }));
  await assertSucceeds(report("second-artist"));
  await assertSucceeds(report("third-artist"));
  let after;
  await testEnv.withSecurityRulesDisabled(async (context) => { after = (await getDoc(doc(context.firestore(), "community_posts", "seed-post"))).data(); });
  assert.equal(after.reportCount, 3);
  assert.equal(after.hidden, true);
  const artist = testEnv.authenticatedContext("new-artist").firestore();
  await assertFails(getDoc(doc(artist, "community_reports", "seed-post_owner")));
  await assertSucceeds(getDoc(doc(testEnv.authenticatedContext("reviewer").firestore(), "community_reports", "seed-post_owner")));
});

test("activity scores are counted by community admins and each artist reads only their own", async () => {
  const editor = testEnv.authenticatedContext("editor").firestore();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const curator = testEnv.authenticatedContext("approved-professional").firestore();
  await assertSucceeds(setDoc(doc(editor, "activity_scores", "owner"), { uid: "owner", total: 40, marks: { work: true, steady: false, meet: false, community: false } }));
  await assertSucceeds(setDoc(doc(editor, "activity_inputs", "owner"), { offlineDates: ["2026-12-10"] }));
  await assertSucceeds(setDoc(doc(editor, "activity_runs", "latest"), { artists: 1 }));
  await assertSucceeds(getDoc(doc(owner, "activity_scores", "owner")));
  await assertFails(getDoc(doc(curator, "activity_scores", "owner")));
  await assertFails(setDoc(doc(owner, "activity_scores", "owner"), { total: 120 }));
  await assertFails(getDoc(doc(owner, "activity_inputs", "owner")));
  await assertFails(setDoc(doc(owner, "activity_inputs", "owner"), { offlineDates: ["2026-12-11"] }));
});

test("editor picks and activity marks are set by community admins only", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "public_profiles", "owner-profile"), { slug: "owner-profile" });
  });
  const editor = testEnv.authenticatedContext("editor").firestore();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const stranger = testEnv.authenticatedContext("stranger").firestore();
  await assertSucceeds(updateDoc(doc(editor, "public_profiles", "owner-profile"), { editorPicks: ["2026-12"], activityMarks: { work: true, steady: false, meet: false, community: false } }));
  await assertFails(updateDoc(doc(editor, "public_profiles", "owner-profile"), { published: false }));
  await assertFails(updateDoc(doc(owner, "public_profiles", "owner-profile"), { editorPicks: ["2026-11"] }));
  await assertFails(updateDoc(doc(owner, "public_profiles", "owner-profile"), { activityMarks: { work: true, steady: true, meet: true, community: true } }));
  await assertSucceeds(updateDoc(doc(owner, "public_profiles", "owner-profile"), { bio: "still editable" }));
  await assertFails(setDoc(doc(owner, "public_profiles", "self-picked"), { ownerUid: "owner", slug: "self-picked", editorPicks: ["2026-12"] }));
  await assertSucceeds(setDoc(doc(editor, "editor_picks", "2026-12"), { month: "2026-12", slugs: ["owner-profile"] }));
  await assertSucceeds(getDoc(doc(stranger, "editor_picks", "2026-12")));
  await assertFails(setDoc(doc(owner, "editor_picks", "2026-12"), { month: "2026-12", slugs: ["owner-profile"] }));
});

const entry = (over = {}) => ({ month: "2026-12", uid: "owner", authorName: "한지우", authorSlug: "owner-profile", title: "새벽", note: "", year: "2026", medium: "Oil", imageUrl: "https://img.example/a.jpg", displayImageUrl: "", thumbnailImageUrl: "", hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over });
const studioPost = (over = {}) => ({ uid: "owner", authorName: "한지우", authorSlug: "owner-profile", title: "작업 과정", note: "", videoUrl: "", coverUrl: "https://img.example/1.jpg", photos: ["https://img.example/1.jpg", "https://img.example/2.jpg", "https://img.example/3.jpg"], hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over });

test("reviewed artists enter an open challenge once a month, under their own name", async () => {
  await seedCommunity();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "challenges", "2026-12"), { month: "2026-12", themeKo: "빛", status: "open" });
    await setDoc(doc(context.firestore(), "challenges", "2026-11"), { month: "2026-11", themeKo: "물", status: "closed" });
  });
  const owner = testEnv.authenticatedContext("owner").firestore();
  const pending = testEnv.authenticatedContext("new-artist").firestore();
  const editor = testEnv.authenticatedContext("editor").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(owner, "challenge_entries", "2026-12_someone"), entry()));
  await assertFails(setDoc(doc(owner, "challenge_entries", "2026-11_owner"), entry({ month: "2026-11" })));
  await assertFails(setDoc(doc(owner, "challenge_entries", "2026-12_owner"), entry({ authorName: "남의 이름" })));
  await assertFails(setDoc(doc(owner, "challenge_entries", "2026-12_owner"), entry({ imageUrl: "javascript:alert(1)" })));
  await assertFails(setDoc(doc(pending, "challenge_entries", "2026-12_new-artist"), entry({ uid: "new-artist", authorName: "New", authorSlug: "" })));
  await assertSucceeds(setDoc(doc(owner, "challenge_entries", "2026-12_owner"), entry()));
  await assertSucceeds(updateDoc(doc(owner, "challenge_entries", "2026-12_owner"), { title: "새벽 2", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(owner, "challenge_entries", "2026-12_owner"), { hidden: false, uid: "owner", month: "2026-11" }));
  await assertSucceeds(getDocs(query(collection(visitor, "challenge_entries"), where("month", "==", "2026-12"), where("hidden", "==", false))));
  await assertSucceeds(updateDoc(doc(editor, "challenge_entries", "2026-12_owner"), { hidden: true }));
  await assertFails(getDoc(doc(visitor, "challenge_entries", "2026-12_owner")));
  await assertSucceeds(getDoc(doc(owner, "challenge_entries", "2026-12_owner")));
  await assertFails(setDoc(doc(owner, "challenges", "2026-12"), { status: "open" }));
  await assertSucceeds(setDoc(doc(editor, "challenges", "2027-01"), { month: "2027-01", themeKo: "흙", status: "open" }));
});

test("open studio posts need a video with a cover or three photos", async () => {
  await seedCommunity();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(owner, "studio_posts", "s1"), studioPost()));
  await assertSucceeds(setDoc(doc(owner, "studio_posts", "s2"), studioPost({ photos: [], videoUrl: "https://img.example/v.mp4", coverUrl: "https://img.example/c.jpg" })));
  await assertFails(setDoc(doc(owner, "studio_posts", "s3"), studioPost({ photos: ["https://img.example/1.jpg", "https://img.example/2.jpg"] })));
  await assertFails(setDoc(doc(owner, "studio_posts", "s4"), studioPost({ uid: "second-artist" })));
  await assertFails(updateDoc(doc(owner, "studio_posts", "s1"), { hidden: true }));
  await assertSucceeds(updateDoc(doc(owner, "studio_posts", "s1"), { title: "고친 제목", updatedAt: serverTimestamp() }));
  await assertSucceeds(getDocs(query(collection(visitor, "studio_posts"), where("hidden", "==", false))));
});

test("draws are confirmed once by community admins and read by everyone", async () => {
  const editor = testEnv.authenticatedContext("editor").firestore();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const draw = { kind: "challenge", period: "2026-12", winners: [], by: "editor", confirmedAt: serverTimestamp() };
  await assertFails(setDoc(doc(owner, "draws", "challenge_2026-12"), { ...draw, by: "owner" }));
  await assertFails(setDoc(doc(editor, "draws", "challenge_2026-11"), draw));
  await assertSucceeds(setDoc(doc(editor, "draws", "challenge_2026-12"), draw));
  await assertFails(updateDoc(doc(editor, "draws", "challenge_2026-12"), { winners: [{ uid: "x" }] }));
  await assertSucceeds(updateDoc(doc(editor, "draws", "challenge_2026-12"), { noticePostId: "n1" }));
  await assertFails(deleteDoc(doc(editor, "draws", "challenge_2026-12")));
  await assertSucceeds(getDoc(doc(visitor, "draws", "challenge_2026-12")));
  await assertSucceeds(setDoc(doc(editor, "program_feature", "current"), { challenge: draw }));
  await assertFails(setDoc(doc(owner, "program_feature", "current"), { challenge: draw }));
});

test("credits come from UNFRAME with a ledger entry and are spent at the listed price", async () => {
  await seedCommunity();
  const editor = testEnv.authenticatedContext("editor").firestore();
  const owner = testEnv.authenticatedContext("owner").firestore();
  const other = testEnv.authenticatedContext("second-artist").firestore();
  const grant = (firestore, entryId, delta, reason = "challenge_draw") => {
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, "credit_wallets", "owner"), { balance: increment(delta), lastEntry: entryId, updatedAt: serverTimestamp() }, { merge: true });
    batch.set(doc(firestore, "credit_ledger", entryId), { uid: "owner", delta, reason, by: firestore === editor ? "editor" : "owner", createdAt: serverTimestamp() });
    return batch.commit();
  };
  await assertFails(grant(owner, "self", 50, "admin_grant"));
  await assertSucceeds(grant(editor, "challenge_2026-12_owner", 3));
  await assertFails(grant(editor, "challenge_2026-12_owner", 3));
  await assertFails(grant(editor, "too-much", 500, "admin_grant"));
  await assertFails(grant(editor, "bad-reason", 5, "ranking_boost"));
  await assertSucceeds(grant(editor, "gift", 5, "admin_grant"));
  assert.equal((await getDoc(doc(owner, "credit_wallets", "owner"))).data().balance, 8);
  await assertFails(getDoc(doc(other, "credit_wallets", "owner")));

  const spend = (entryId, reason, delta, nextBalance) => {
    const batch = writeBatch(owner);
    batch.update(doc(owner, "credit_wallets", "owner"), { balance: nextBalance, lastEntry: entryId, updatedAt: serverTimestamp() });
    batch.set(doc(owner, "credit_ledger", entryId), { uid: "owner", delta, reason, chars: 100, createdAt: serverTimestamp() });
    return batch.commit();
  };
  await assertFails(spend("cheap", "translate_long", -1, 7));
  await assertFails(spend("mismatch", "note_polish", -2, 7));
  await assertFails(spend("up", "note_polish", 2, 10));
  await assertSucceeds(spend("use-1", "note_polish", -2, 6));
  await assertSucceeds(spend("use-2", "portfolio_intro", -3, 3));
  await assertSucceeds(spend("use-3", "translate_long", -3, 0));
  await assertFails(spend("use-4", "work_caption", -1, -1));
  await assertSucceeds(getDocs(query(collection(owner, "credit_ledger"), where("uid", "==", "owner"))));
  await assertFails(getDocs(query(collection(other, "credit_ledger"), where("uid", "==", "owner"))));
  await assertFails(updateDoc(doc(owner, "credit_ledger", "use-1"), { delta: 0 }));
});

test("a short hold on the wallet keeps two tools from sharing one balance", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "credit_wallets", "owner"), { balance: 5, lastEntry: "seed", updatedAt: new Date() });
  });
  const owner = testEnv.authenticatedContext("owner").firestore();
  const other = testEnv.authenticatedContext("second-artist").firestore();
  await assertFails(updateDoc(doc(other, "credit_wallets", "owner"), { lockedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(owner, "credit_wallets", "owner"), { lockedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(owner, "credit_wallets", "owner"), { lockedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(owner, "credit_wallets", "owner"), { balance: 50 }));
  const { deleteField } = require("firebase/firestore");
  await assertSucceeds(updateDoc(doc(owner, "credit_wallets", "owner"), { lockedAt: deleteField() }));
});

test("saved-call preparation fields remain owner-private under favorites rules", async () => {
  const owner = testEnv.authenticatedContext("owner").firestore();
  const other = testEnv.authenticatedContext("pending-professional").firestore();
  const guest = testEnv.unauthenticatedContext().firestore();
  const preparation = { deadline: "2027-01-13", requirements: [{ id: "cv", label: "CV", done: false }], pdfHistory: [] };
  const path = ["favorites", "private-saved-call"];
  const call = { ownerUid: "owner", recordType: "saved_call", targetType: "opportunity", targetId: "outside", title: "Outside", callPrep: preparation };
  await assertSucceeds(setDoc(doc(owner, ...path), call));
  await assertSucceeds(updateDoc(doc(owner, ...path), { "callPrep.deadline": "2027-01-15" }));
  const snapshot = await assertSucceeds(getDocs(query(collection(owner, "favorites"), where("ownerUid", "==", "owner"))));
  assert.equal(snapshot.docs.find(item => item.id === path[1]).data().callPrep.deadline, "2027-01-15");
  await assertFails(getDoc(doc(other, ...path)));
  await assertFails(getDoc(doc(guest, ...path)));
  await assertFails(getDocs(query(collection(other, "favorites"), where("ownerUid", "==", "owner"))));
  await assertFails(updateDoc(doc(other, ...path), { callPrep: preparation }));
  await assertFails(updateDoc(doc(owner, ...path), { ownerUid: "pending-professional" }));
  await assertFails(setDoc(doc(other, "favorites", "pretend-owner"), call));
  await assertSucceeds(setDoc(doc(owner, "favorites", "saved-call-owner::outside"), {
    ownerUid: "owner", recordType: "saved_call", targetType: "opportunity", targetId: "outside",
    importedTitle: "Public title",
  }, { merge: true }));
});

test("only reviewers decide work sales; the artist reads their own", async () => {
  const id = "owner__w1";
  const decision = (uid) => ({ ownerUid: "owner", workId: "w1", status: "confirmed", price: 1200000, title: "Blue Room", imageUrl: "", note: "", decidedBy: uid, decidedAt: serverTimestamp() });
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const other = testEnv.authenticatedContext("pending-professional").firestore();
  const reviewer = testEnv.authenticatedContext("reviewer").firestore();
  await assertFails(setDoc(doc(owner, "work_sales", id), decision("owner")));
  await assertFails(setDoc(doc(testEnv.authenticatedContext("editor").firestore(), "work_sales", id), decision("editor")));
  await assertFails(setDoc(doc(reviewer, "work_sales", id), { ...decision("reviewer"), price: 0 }));
  await assertFails(setDoc(doc(reviewer, "work_sales", "wrong"), decision("reviewer")));
  await assertSucceeds(setDoc(doc(reviewer, "work_sales", id), decision("reviewer")));
  await assertFails(updateDoc(doc(owner, "work_sales", id), { price: 1 }));
  await assertSucceeds(getDocs(query(collection(owner, "work_sales"), where("ownerUid", "==", "owner"))));
  await assertFails(getDocs(query(collection(other, "work_sales"), where("ownerUid", "==", "owner"))));
  await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "work_sales", id)));
});

test("only a super admin reaches the store connection", async () => {
  const path = ["private_integrations", "imweb"];
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "admins", "imweb-super"), { active: true, role: "super_admin" });
  });
  const boss = testEnv.authenticatedContext("imweb-super").firestore();
  await assertSucceeds(setDoc(doc(boss, ...path), { sealed: "x" }));
  await assertSucceeds(getDoc(doc(boss, ...path)));
  for (const uid of ["reviewer", "editor", "owner"]) {
    const other = testEnv.authenticatedContext(uid).firestore();
    await assertFails(getDoc(doc(other, ...path)));
    await assertFails(setDoc(doc(other, ...path), { sealed: "y" }));
  }
  await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), ...path)));
});

test("artists write only their own store page and only a super admin records products", async () => {
  const id = "owner__w1";
  const page = (uid, patch = {}) => ({ ownerUid: "owner", workId: "w1", status: "draft", drafts: 0, copy: {}, settings: {}, updatedAt: serverTimestamp(), updatedBy: uid, ...patch });
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const other = testEnv.authenticatedContext("pending-professional").firestore();
  const reviewer = testEnv.authenticatedContext("reviewer").firestore();
  const boss = testEnv.authenticatedContext("super").firestore();
  await assertSucceeds(getDoc(doc(owner, "work_pages", id)));
  await assertSucceeds(getDoc(doc(owner, "store_products", id)));
  await assertFails(getDoc(doc(other, "work_pages", id)));
  await assertFails(setDoc(doc(other, "work_pages", id), page("pending-professional")));
  await assertFails(setDoc(doc(owner, "work_pages", "owner__w2"), page("owner")));
  await assertSucceeds(setDoc(doc(owner, "work_pages", id), page("owner", { drafts: 2 })));
  await assertFails(setDoc(doc(owner, "work_pages", id), page("owner", { drafts: 1 })));
  await assertFails(setDoc(doc(owner, "work_pages", id), page("owner", { drafts: 6 })));
  await assertFails(setDoc(doc(owner, "work_pages", id), page("owner", { drafts: 2, price: 1 })));
  await assertFails(deleteDoc(doc(owner, "work_pages", id)));
  await assertSucceeds(setDoc(doc(reviewer, "work_pages", id), page("reviewer", { drafts: 2, status: "ready" })));
  await assertFails(setDoc(doc(testEnv.authenticatedContext("editor").firestore(), "work_pages", id), page("editor", { drafts: 2 })));
  const product = { ownerUid: "owner", workId: "w1", status: "created", productNo: 1 };
  for (const db of [owner, reviewer]) await assertFails(setDoc(doc(db, "store_products", id), product));
  await assertSucceeds(setDoc(doc(boss, "store_products", id), product));
  await assertSucceeds(getDoc(doc(owner, "store_products", id)));
  await assertFails(getDoc(doc(other, "store_products", id)));
  await assertSucceeds(getDocs(collection(reviewer, "store_products")));
});

test("owners keep only their own sealed inquiry address, and can close their account", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "public_profiles", "owner-profile"), { slug: "owner-profile" });
  });
  const owner = testEnv.authenticatedContext("owner", { email: "owner@example.com" }).firestore();
  const other = testEnv.authenticatedContext("pending-professional", { email: "pending@example.com" }).firestore();
  const page = doc(owner, "public_profiles", "owner-profile");
  await assertSucceeds(updateDoc(page, { inquiryMail: "v1.sealed" }));
  await assertFails(updateDoc(page, { inquiryMail: 1 }));
  await assertFails(updateDoc(page, { inquiryMail: "x".repeat(1001) }));
  await assertFails(updateDoc(doc(other, "public_profiles", "owner-profile"), { inquiryMail: "v1.other" }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { legalConsent: { version: "1", agreedAt: new Date() } }));
  await assertFails(deleteDoc(doc(other, "public_profiles", "owner-profile")));
  await assertFails(deleteDoc(doc(other, "users", "owner")));
  for (const [name, field] of [["private_viewing_rooms", "ownerUid"], ["favorites", "ownerUid"], ["follows", "ownerUid"], ["shortlists", "ownerUid"], ["studio_posts", "uid"], ["challenge_entries", "uid"], ["community_posts", "authorUid"], ["community_votes", "uid"], ["artists", "ownerUid"], ["public_profiles", "ownerUid"]]) {
    await assertSucceeds(getDocs(query(collection(owner, name), where(field, "==", "owner"))));
  }
  await assertSucceeds(getDocs(query(collection(owner, "work_inquiries"), where("recipientUid", "==", "owner"), where("status", "==", "new"))));
  await assertSucceeds(deleteDoc(page));
  await assertSucceeds(deleteDoc(doc(owner, "users", "owner")));
});
