import { deleteUser, type User } from "firebase/auth";
import { collection, deleteDoc, doc, getDocs, query, where, type Firestore } from "firebase/firestore";

// Records the owner may delete under firestore.rules. Uploaded-file records stay,
// so the team can find and remove the files themselves.
const owned: Array<[collection: string, field: string]> = [
  ["private_viewing_rooms", "ownerUid"], ["favorites", "ownerUid"], ["follows", "ownerUid"], ["shortlists", "ownerUid"],
  ["studio_posts", "uid"], ["challenge_entries", "uid"], ["community_posts", "authorUid"], ["community_votes", "uid"], ["artists", "ownerUid"],
];

export class ClosureError extends Error { constructor(readonly reason: "unavailable" | "failed") { super(reason); } }

/** The person must have signed in again just before this. */
export async function closeAccount(user: User, db: Firestore) {
  const response = await fetch("/api/account-closure", { method: "POST", headers: { authorization: `Bearer ${await user.getIdToken(true)}` } }).catch(() => null);
  if (!response?.ok) throw new ClosureError("unavailable");

  // Some of these are refused by the rules (a closed challenge, a reviewed crew
  // record). The team was told above and clears what is left.
  await Promise.allSettled(owned.map(async ([name, field]) => {
    const found = await getDocs(query(collection(db, name), where(field, "==", user.uid)));
    await Promise.allSettled(found.docs.map((item) => deleteDoc(item.ref)));
  }));
  // These two must go, or the account is not closed.
  const pages = await getDocs(query(collection(db, "public_profiles"), where("ownerUid", "==", user.uid)));
  await Promise.all(pages.docs.map((item) => deleteDoc(item.ref)));
  await deleteDoc(doc(db, "users", user.uid));
  await deleteUser(user);
}
