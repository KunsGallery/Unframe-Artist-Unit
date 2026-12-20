// The saved work, its sale decision and its photo, for the store page routes.
import type { ArtistSiteWork } from "../profile";
import { saleDecisionId, saleState, type SaleDecision } from "../work-sale";
import { publicWorkObject } from "./reel-image-source";
import type { StoredRecord } from "./user-firestore";

export type ReadRecord = (idToken: string, collection: string, id: string) => Promise<StoredRecord | null>;
export type WorkSource = { id: string; work: ArtistSiteWork; user: Record<string, unknown>; decision: SaleDecision };
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;

/** Null unless UNFRAME's confirmation still covers the work exactly as it is saved now. */
export async function confirmedWork(idToken: string, ownerUid: unknown, workId: unknown, read: ReadRecord): Promise<WorkSource | null> {
  if (typeof ownerUid !== "string" || typeof workId !== "string" || !idPattern.test(ownerUid) || !idPattern.test(workId)) return null;
  const id = saleDecisionId(ownerUid, workId);
  const [user, sale] = await Promise.all([read(idToken, "users", ownerUid), read(idToken, "work_sales", id)]);
  const work = (Array.isArray(user?.data.siteWorks) ? user.data.siteWorks as ArtistSiteWork[] : []).find((item) => item?.id === workId);
  const decision = sale?.data as SaleDecision | undefined;
  return user && work && decision && saleState(work, decision) === "confirmed" ? { id, work, user: user.data, decision } : null;
}

const types = new Set(["image/jpeg", "image/png", "image/webp"]);
/** The first stored size of the photo that fits under `limit` bytes. */
export async function workPhoto(work: ArtistSiteWork, ownerUid: string, limit: number, sizes: (keyof ArtistSiteWork)[]): Promise<{ type: string; bytes: Buffer } | null> {
  for (const key of sizes) {
    const url = publicWorkObject(work[key], ownerUid);
    if (!url) continue;
    const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(6000) });
    const type = response.headers.get("content-type")?.split(";")[0].toLowerCase() || "";
    if (!response.ok || !types.has(type) || Number(response.headers.get("content-length")) > limit) { await response.body?.cancel(); continue; }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length && bytes.length <= limit) return { type, bytes };
  }
  return null;
}
