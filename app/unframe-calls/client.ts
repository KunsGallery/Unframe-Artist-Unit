"use client";

import { useEffect, useState } from "react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase-client";
import { callDay, joinCallsUrl, savedTargetId, type UnframeCall } from "./model";

export async function fetchUnframeCalls(timeout = 8000): Promise<UnframeCall[]> {
  const response = await fetch("/api/unframe-calls", { signal: AbortSignal.timeout(timeout) });
  const body = response.ok ? await response.json() as { calls?: UnframeCall[] | null } : null;
  if (!Array.isArray(body?.calls)) throw new Error("Open calls are unavailable.");
  return body.calls;
}

export type CallsState = { state: "loading" | "ready" | "error"; calls: UnframeCall[]; now: Date };

/** The list, and a clock that moves every half minute so a call closes on screen too. */
export function useUnframeCalls(): CallsState {
  const [value, setValue] = useState<CallsState>(() => ({ state: "loading", calls: [], now: new Date() }));
  useEffect(() => {
    let alive = true;
    fetchUnframeCalls()
      .then((calls) => { if (alive) setValue({ state: "ready", calls, now: new Date() }); })
      .catch(() => { if (alive) setValue({ state: "error", calls: [], now: new Date() }); });
    const timer = setInterval(() => setValue((current) => ({ ...current, now: new Date() })), 30000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  return value;
}

/**
 * Adds a call to the artist's private preparation list (/dashboard/calls). The id is
 * fixed per artist and call, so saving again never makes a second entry and leaves
 * the artist's own title, deadline, checklist and PDF history alone.
 */
export async function saveUnframeCall(uid: string, call: UnframeCall) {
  if (!db || !uid) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, "favorites", `saved-unframe-${encodeURIComponent(uid)}::${encodeURIComponent(call.id)}`), {
    ownerUid: uid, recordType: "saved_call", targetType: "opportunity", targetId: savedTargetId(call.id),
    sourceKind: "uau_opportunity", importedTitle: call.title, importedSourceUrl: joinCallsUrl, importedDeadline: callDay(call.closesAt),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
