"use client";

import { collection, doc, getDoc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where } from "firebase/firestore";
import { db } from "../../firebase-client";
import {
  CallPrepError, addCallRequirement, appendCallPdfRecord, newCallPdfRecord, normalizeCallDeadline,
  readCallRecord, removeCallRequirement, safeCallId, safeCallSource, setCallRequirement, sortedCallRecords, validateCallFields,
  type CallFields, type CallPreparation, type SavedCall,
} from "./call-prep-model";

const COLLECTION = "favorites";
const firestore = () => {
  if (!db) throw new CallPrepError("unavailable");
  return db;
};
const ownCallRef = (uid: string, callId: string) => {
  if (!uid || !safeCallId(callId)) throw new CallPrepError("not_found");
  return doc(firestore(), COLLECTION, callId);
};

export function subscribeSavedCalls(uid: string, next: (calls: SavedCall[]) => void, fail: (error: unknown) => void) {
  if (!uid) throw new CallPrepError("not_found");
  return onSnapshot(query(collection(firestore(), COLLECTION), where("ownerUid", "==", uid)), snap => {
    next(sortedCallRecords(snap.docs.map(item => readCallRecord(item.id, item.data(), uid)).filter((row): row is SavedCall => row != null)));
  }, fail);
}

export async function readSavedCall(uid: string, callId: string): Promise<SavedCall> {
  const snapshot = await getDoc(ownCallRef(uid, callId));
  const call = readCallRecord(callId, snapshot.data(), uid);
  if (!call) throw new CallPrepError("not_found");
  return call;
}

export async function addManualSavedCall(uid: string, input: CallFields) {
  if (!uid) throw new CallPrepError("not_found");
  const fields = validateCallFields(input);
  const ref = doc(collection(firestore(), COLLECTION));
  await setDoc(ref, {
    ownerUid: uid, recordType: "saved_call", targetType: "opportunity", targetId: ref.id,
    title: fields.title, sourceUrl: fields.sourceUrl, sourceKind: "manual",
    callPrep: { deadline: fields.deadline, requirements: [], pdfHistory: [] },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return ref.id;
}

async function changeSavedCall(uid: string, callId: string, change: (call: SavedCall) => { preparation: CallPreparation; title?: string; sourceUrl?: string }) {
  const ref = ownCallRef(uid, callId);
  // Apply edits to the latest private record so parallel checklist and portfolio writes don't clobber each other.
  await runTransaction(firestore(), async transaction => {
    const snapshot = await transaction.get(ref);
    const call = readCallRecord(callId, snapshot.data(), uid);
    if (!call) throw new CallPrepError("not_found");
    const result = change(call);
    const patch: Record<string, unknown> = { callPrep: result.preparation, updatedAt: serverTimestamp() };
    if (result.title !== undefined) patch.title = result.title;
    if (result.sourceUrl !== undefined) patch.sourceUrl = result.sourceUrl;
    transaction.update(ref, patch);
  });
}

export async function updateSavedCallDetails(uid: string, callId: string, input: CallFields) {
  const fields = validateCallFields(input);
  await changeSavedCall(uid, callId, call => ({
    preparation: { ...call.preparation, deadline: fields.deadline },
    title: fields.title, sourceUrl: fields.sourceUrl,
  }));
}

export function addSavedCallRequirement(uid: string, callId: string, label: string) {
  const key = doc(collection(firestore(), COLLECTION)).id;
  return changeSavedCall(uid, callId, call => ({ preparation: addCallRequirement(call.preparation, label, key) }));
}

export function setSavedCallRequirement(uid: string, callId: string, id: string, done: boolean) {
  return changeSavedCall(uid, callId, call => ({ preparation: setCallRequirement(call.preparation, id, done) }));
}

export function removeSavedCallRequirement(uid: string, callId: string, id: string) {
  return changeSavedCall(uid, callId, call => ({ preparation: removeCallRequirement(call.preparation, id) }));
}

/** P1 bridge: call only after explicit user confirmation that they've saved the PDF. */
export async function recordCallPdfExport(uid: string, callId: string, details: { filename: string; preset: string }) {
  const key = doc(collection(firestore(), COLLECTION)).id;
  const entry = newCallPdfRecord(key, details.filename, details.preset, Date.now());
  await changeSavedCall(uid, callId, call => ({ preparation: appendCallPdfRecord(call.preparation, entry) }));
  return entry;
}

export type PublicCallBookmark = { id: string; title: string; sourceUrl: string; deadline: string };

async function getPublicCall(id: string): Promise<PublicCallBookmark | null> {
  if (!safeCallId(id)) return null;
  const snapshot = await getDoc(doc(firestore(), "opportunities", id));
  const row = snapshot.data();
  if (row?.published !== true || typeof row.title !== "string" || !row.title.trim()) return null;
  return {
    id, title: row.title.trim().slice(0,180),
    sourceUrl: safeCallSource(row.sourceUrl) || safeCallSource(row.applyUrl) || safeCallSource(row.url),
    deadline: normalizeCallDeadline(row.deadline),
  };
}

// Read only bookmarks belonging to the signed-in user. Older "saved" buttons wrote an
// engagement event, whose rules permit only toggling it; never attach private prep to it.
export async function getPublicCallBookmarks(uid: string): Promise<PublicCallBookmark[]> {
  if (!uid) throw new CallPrepError("not_found");
  const snap = await getDocs(query(collection(firestore(), "engagement_events"),
    where("actorUid", "==", uid)));
  const ids = Array.from(new Set(snap.docs.flatMap(item => {
    const data = item.data();
    return data.action === "save" && data.targetType === "opportunity" && data.active !== false && safeCallId(data.targetId) ? [data.targetId] : [];
  })));
  const results = await Promise.allSettled(ids.map(getPublicCall));
  return results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
}

export async function importSavedCall(uid: string, publicId: string) {
  if (!safeCallId(uid) || !safeCallId(publicId)) throw new CallPrepError("not_found");
  const call = await getPublicCall(publicId);
  if (!call) throw new CallPrepError("not_found");
  const own = await getDocs(query(collection(firestore(), COLLECTION), where("ownerUid", "==", uid)));
  const existing = own.docs.find(snapshot => {
    const item = readCallRecord(snapshot.id, snapshot.data(), uid);
    return item?.targetId === publicId && item.sourceKind === "uau_opportunity";
  });
  if (existing) return existing.id;
  const ref = doc(firestore(), COLLECTION, "saved-call-" + encodeURIComponent(uid) + "::" + encodeURIComponent(publicId));
  // Missing documents can't be read under the existing owner rule. A merge into the
  // deterministic key deduplicates simultaneous imports without overwriting private fields.
  await setDoc(ref, {
    ownerUid: uid, recordType: "saved_call", targetType: "opportunity", targetId: publicId,
    sourceKind: "uau_opportunity", importedTitle: call.title,
    importedSourceUrl: call.sourceUrl, importedDeadline: call.deadline,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return ref.id;
}

// Same stable private preparation format as a bookmarked opportunity; do not
// replace an artist's edited fields, checklist, or PDF history on repeated saves.
export async function saveGalleryCallForArtist(uid:string,galleryId:string,callId:string,fields:CallFields){
  if(!safeCallId(uid)||!safeCallId(galleryId)||!safeCallId(callId))throw new CallPrepError("not_found");
  const clean=validateCallFields(fields);
  const targetId="gallery:"+galleryId+":"+callId;
  const ref=doc(firestore(),COLLECTION,"saved-gallery-"+encodeURIComponent(uid)+"::"+encodeURIComponent(galleryId)+"::"+encodeURIComponent(callId));
  await setDoc(ref,{ownerUid:uid,recordType:"saved_call",targetType:"opportunity",targetId,
    sourceKind:"uau_opportunity",importedTitle:clean.title,importedSourceUrl:clean.sourceUrl,importedDeadline:clean.deadline,updatedAt:serverTimestamp()},{merge:true});
}
