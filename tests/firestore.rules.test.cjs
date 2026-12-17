const { readFile } = require("node:fs/promises");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } = require("firebase/firestore");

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
    createdAt: new Date(),
  }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { displayName: "Updated" }));
  await assertSucceeds(updateDoc(doc(owner, "users", "owner"), { cvSettings: { nameEn: "Owner", birthYear: "1990", font: "sans" } }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { verificationStatus: "rejected" }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { foundingNumber: 2 }));
  await assertFails(updateDoc(doc(owner, "users", "owner"), { accessStatus: "approved" }));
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
