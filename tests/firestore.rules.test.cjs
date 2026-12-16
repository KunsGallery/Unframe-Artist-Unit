const { readFile } = require("node:fs/promises");
const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } = require("firebase/firestore");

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
