"use client";

import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "../firebase-client";
import { firestoreValues } from "../firestore-values";
import { makeImageVariants } from "../image-variants";
import { withoutMembership, type ArtistSiteWork, type UauUserProfile } from "../profile";
import { uploadToR2 } from "../r2-upload";
import { importPatch, readJoinFound, toSiteWork, type FieldKey, type ImportOrbs, type JoinFound, type JoinWork } from "./model";

export type ImportProblem = "sign-in" | "no-google" | "no-account" | "no-data" | "busy" | "failed";
export class ImportError extends Error { constructor(readonly code: ImportProblem) { super(code); } }

async function ask(user: User, path: string, body: Record<string, unknown>) {
  return fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify(body) });
}

async function askIndex(user: User, action: "preview" | "complete" | "list") {
  const response = await ask(user, "/api/join-import", { action });
  const answer = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new ImportError((answer.code as ImportProblem) || "failed");
  return answer;
}

export const findJoinInfo = async (user: User) => readJoinFound(await askIndex(user, "preview"));

/** Tells join the import is finished; the server then adds the thank-you Orbs. */
export async function finishImport(user: User): Promise<ImportOrbs> {
  const { orbs } = await askIndex(user, "complete");
  return orbs === "paid" || orbs === "already" || orbs === "used" ? orbs : "waiting";
}

export async function listImports(user: User) {
  const { imports } = await askIndex(user, "list");
  return (Array.isArray(imports) ? imports : []).filter((item): item is { uauUid: string; importedAt: string } => typeof item?.uauUid === "string");
}

// The photo is saved the same way as one picked from the device: original first, then screen sizes.
async function copyPhoto(user: User, work: JoinWork): Promise<Partial<ArtistSiteWork>> {
  const response = await ask(user, "/api/join-import/photo", { applicationId: work.applicationId, index: work.index });
  if (!response.ok) throw new Error(`photo ${response.status}`);
  const blob = await response.blob();
  const file = new File([blob], `${work.title}.${blob.type.split("/")[1] || "jpg"}`, { type: blob.type });
  const options = { assetType: "work", entityId: user.uid } as const;
  const original = await uploadToR2(file, options);
  try {
    const sizes = await makeImageVariants(file);
    const display = await uploadToR2(sizes.display.file, options);
    const thumbnail = await uploadToR2(sizes.thumbnail.file, options);
    return { imageUrl: original.publicUrl, displayImageUrl: display.publicUrl, thumbnailImageUrl: thumbnail.publicUrl, displayImageWidth: sizes.display.width, thumbnailImageWidth: sizes.thumbnail.width };
  } catch { return { imageUrl: original.publicUrl }; }
}

/** Copies the photos, then fills the empty places in one go. Works whose photo failed come without it. */
export async function runImport(user: User, found: JoinFound, picked: FieldKey[], works: JoinWork[], onPhoto: (done: number) => void) {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const ready: ArtistSiteWork[] = [];
  const withoutPhoto: string[] = [];
  for (const work of works) {
    onPhoto(ready.length);
    try {
      if (!work.previewUrl) throw new Error("no photo");
      ready.push(toSiteWork(work, await copyPhoto(user, work)));
    } catch { ready.push(toSiteWork(work)); withoutPhoto.push(work.title); }
  }
  onPhoto(works.length);

  const count = await runTransaction(firestore, async (transaction) => {
    const userRef = doc(firestore, "users", user.uid);
    const snapshot = await transaction.get(userRef);
    const current = snapshot.data() as UauUserProfile | undefined;
    if (current?.accountType !== "artist") throw new Error("Artist accounts only.");
    const publicRef = current.publicSlug ? doc(firestore, "public_profiles", current.publicSlug) : null;
    const publicPage = publicRef ? await transaction.get(publicRef) : null;
    const patch = importPatch(found, picked, ready, current);
    if (!patch.count) return 0;
    const shared = { ...(patch.artistStatement ? { artistStatement: patch.artistStatement } : {}), ...(patch.siteWorks ? { siteWorks: patch.siteWorks } : {}) };
    transaction.set(userRef, firestoreValues({ ...shared, ...(Object.keys(patch.intake).length ? { artistIntake: patch.intake } : {}), updatedAt: serverTimestamp() }), { merge: true });
    // Same as the profile steps: an artist who already has a public page sees works and statement there too.
    if (publicRef && Object.keys(shared).length && publicPage?.exists() && publicPage.data().ownerUid === user.uid) transaction.set(publicRef, firestoreValues({ ...withoutMembership(shared), updatedAt: serverTimestamp() }), { merge: true });
    return patch.count;
  });
  return { count, withoutPhoto };
}
