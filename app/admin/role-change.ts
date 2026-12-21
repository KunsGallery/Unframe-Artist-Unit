import { deleteField, doc, runTransaction } from "firebase/firestore";
import { db } from "../firebase-client";
import { createNotification } from "../notifications";
import { accountTypes, roleNameKo } from "../account-types";

export { roleNameKo };

type RoleRequest = { uid: string; requestedAccountType?: unknown; publicSlug?: unknown };

// Decides a role change the owner asked for. The private and public copies move
// together, so an artist who becomes a gallery also leaves the artist list.
export async function decideRoleChange(item: RoleRequest, approve: boolean) {
  const next = accountTypes.find((type) => type.value === item.requestedAccountType)?.value;
  if (!db || (approve && !next)) throw new Error("Unknown role request.");
  const firestore = db;
  await runTransaction(firestore, async (transaction) => {
    const userRef = doc(firestore, "users", item.uid);
    const publicRef = approve && typeof item.publicSlug === "string" && item.publicSlug ? doc(firestore, "public_profiles", item.publicSlug) : null;
    const page = publicRef ? await transaction.get(publicRef) : null;
    transaction.update(userRef, approve ? { accountType: next, accessStatus: "approved", approvedAt: new Date(), requestedAccountType: deleteField(), roleRequestNote: deleteField(), roleRequestedAt: deleteField() } : { requestedAccountType: deleteField(), roleRequestNote: deleteField(), roleRequestedAt: deleteField() });
    if (publicRef && page?.exists() && page.data().ownerUid === item.uid) transaction.update(publicRef, { accountType: next });
  });
  await createNotification({
    recipientUid: item.uid,
    type: "Role access",
    href: "/dashboard",
    title: approve ? `역할이 ‘${roleNameKo(next)}’(으)로 바뀌었어요` : "역할 변경 문의가 승인되지 않았어요",
    body: approve ? "새 역할의 메뉴를 바로 쓸 수 있어요." : "지금 역할이 그대로 유지돼요. 궁금한 점은 UNFRAME에 문의해 주세요.",
  }).catch(() => undefined);
}
