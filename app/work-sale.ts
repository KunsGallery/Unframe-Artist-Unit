// Sale price and store requests on an artist's works. The artist writes both on
// the private users/{uid} copy; only reviewers write work_sales, the decision.
import type { ArtistSiteWork } from "./profile";
import { activeSealTier } from "./membership-seal";

export const maxSalePrice = 10_000_000_000;
export type SaleDecision = { ownerUid: string; workId: string; status: "confirmed" | "returned"; price: number; title: string; imageUrl: string; note?: string };
export type SaleState = "none" | "requested" | "confirmed" | "returned";
export type SaleRow = { ownerUid: string; artistName: string; work: ArtistSiteWork; state: SaleState; decision?: SaleDecision };
type Loose = { id: string; [key: string]: unknown };

export const saleDecisionId = (ownerUid: string, workId: string) => `${ownerUid}__${workId}`;

export function parsePrice(text: string): number | undefined {
  const value = Number(text.replace(/\D/g, ""));
  return value > 0 ? Math.min(value, maxSalePrice) : undefined;
}

export const formatPrice = (price?: number) => price ? price.toLocaleString("en-US") : "";

// UNFRAME keeps 15% of the work price, payment fees included, and pays for any
// points the buyer used. The artist's share never depends on those points, and
// shipping goes to the artist whole because the artist sends the work.
export const saleFeePercent = 15;
export const pointRewardPercent = 1;
export function settlement(price: number, shipping = 0, points = 0) {
  const fee = Math.round(price * saleFeePercent / 100), used = Math.min(Math.max(0, points), price);
  return { buyerPays: price + shipping - used, artistGets: price - fee + shipping, fee, unframeKeeps: fee - used };
}

export function pricePatch(text: string): Partial<ArtistSiteWork> {
  const salePrice = parsePrice(text);
  return salePrice ? { salePrice } : { salePrice: undefined, saleRequested: false };
}

// A decision covers exactly what the admin saw. Changing the price, title or
// image afterwards puts the work back in the waiting list.
export function saleState(work: ArtistSiteWork, decision?: SaleDecision): SaleState {
  if (!work.saleRequested || !work.salePrice || work.saleStatus === "sold" || work.saleStatus === "not-for-sale") return "none";
  const current = decision && decision.price === work.salePrice && decision.title === work.title && decision.imageUrl === (work.imageUrl || "");
  return current ? decision.status : "requested";
}

/** trialUids: accounts whose invite still opens member tools. */
export function saleRows(users: Loose[], profiles: Loose[], decisions: SaleDecision[], trialUids: ReadonlySet<string> = new Set()): SaleRow[] {
  return users.flatMap((user) => {
    const profile = profiles.find((item) => item.id === user.publicSlug && item.ownerUid === user.id);
    if (!profile || !(activeSealTier(profile.membership) || trialUids.has(user.id)) || !Array.isArray(user.siteWorks)) return [];
    return (user.siteWorks as ArtistSiteWork[]).flatMap((work) => {
      const decision = decisions.find((item) => item.ownerUid === user.id && item.workId === work.id);
      const state = saleState(work, decision);
      return state === "none" ? [] : [{ ownerUid: user.id, artistName: String(user.artistName || user.displayName || ""), work, state, decision }];
    });
  });
}
