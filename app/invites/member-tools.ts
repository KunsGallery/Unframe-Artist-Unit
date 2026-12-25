"use client";
// Member tools are open for paid members and, for 30 days, for invited accounts.
// The crest beside the name and gallery feedback stay with paid members only.
import { useEffect, useState } from "react";
import { doc, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "../firebase-client";
import { activeSealTier } from "../membership-seal";

const until = (value: unknown) => (value instanceof Timestamp ? value.toDate() : null);

/** The public pass for one account: open while its end is still ahead. */
export function useTrialPass(uid?: string | null) {
  const [endsAt, setEndsAt] = useState<Date | null>(null);
  useEffect(() => {
    setEndsAt(null);
    if (!db || !uid) return;
    return onSnapshot(doc(db, "trial_passes", uid), snapshot => setEndsAt(until(snapshot.data()?.endsAt)), () => setEndsAt(null));
  }, [uid]);
  return Boolean(endsAt && endsAt.getTime() > Date.now());
}

/** member: paid membership on the public page. trial: an invite's 30 days. tools: either. */
export function useMemberTools(uid?: string | null, slug?: string | null) {
  const [member, setMember] = useState(false);
  const trial = useTrialPass(uid);
  useEffect(() => {
    setMember(false);
    if (!db || !uid || !slug) return;
    return onSnapshot(doc(db, "public_profiles", slug), snapshot => setMember(snapshot.data()?.ownerUid === uid && Boolean(activeSealTier(snapshot.data()?.membership))), () => setMember(false));
  }, [uid, slug]);
  return { member, trial, tools: member || trial };
}
