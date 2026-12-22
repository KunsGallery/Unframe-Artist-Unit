"use client";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase-client";
import type { InquiryAddressState } from "../server/inquiry-address-handler";

/** Keeps the artist's page able to receive inquiry mail. Safe to call again. */
export async function syncInquiryAddress(user: User): Promise<InquiryAddressState | null> {
  try {
    const response = await fetch("/api/inquiry-address", { method: "POST", headers: { authorization: `Bearer ${await user.getIdToken()}` } });
    return response.ok ? (await response.json() as { state?: InquiryAddressState }).state ?? null : null;
  } catch { return null; }
}

/** Null until known, or when the address could not be kept. `verified` re-runs it after confirmation. */
export function useInquiryAddress(user: User | null, enabled: boolean, verified = user?.emailVerified) {
  const [state, setState] = useState<InquiryAddressState | null>(null);
  useEffect(() => {
    if (!user || !enabled) return;
    if (!verified) { setState("unverified"); return; }
    let current = true;
    void syncInquiryAddress(user).then((next) => { if (current) setState(next); });
    return () => { current = false; };
  }, [user, enabled, verified]);
  return state;
}

export function useNewInquiryCount(uid?: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!uid || !db) { setCount(0); return; }
    return onSnapshot(query(collection(db, "work_inquiries"), where("recipientUid", "==", uid), where("status", "==", "new")), (snapshot) => setCount(snapshot.size), () => setCount(0));
  }, [uid]);
  return count;
}
