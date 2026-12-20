// Puts a checked store page into the linked Imweb store. Super admins only.
// Products are always created as not for sale and hidden.
import { cleanSettings, shippingLabels, type PageSettings } from "../work-page/model";
import { freshTokens, isImweb, type ImwebDeps } from "./imweb-connection-handler";
import type { ImwebCategory } from "./imweb";
import { RecordConflict, type StoredRecord } from "./user-firestore";
import { pointRewardPercent } from "../work-sale";
import type { WorkSource } from "./work-page-source";

export type ProductError = "sign_in" | "forbidden" | "bad_request" | "not_configured" | "not_linked" | "relink" | "not_confirmed" | "not_ready" | "exists" | "unsure" | "imweb";
export type ProductBody = { categories?: ImwebCategory[]; url?: string; productNo?: number; error?: ProductError; detail?: string };
export type ProductDeps = Pick<ImwebDeps, "verifyToken" | "readAdmin" | "config" | "now" | "refreshTokens" | "sealTokens" | "openTokens" | "readConnection" | "saveConnection"> & {
  readUnits(accessToken: string): Promise<{ unitCode: string; currency: string }[]>;
  readCategories(accessToken: string, unitCode: string): Promise<ImwebCategory[]>;
  uploadImage(accessToken: string, bytes: Buffer, name: string): Promise<string>;
  createProduct(accessToken: string, product: Record<string, unknown>, images: Buffer[]): Promise<{ productNo: number; productCode: string }>;
  readWork(token: string, ownerUid: unknown, workId: unknown): Promise<WorkSource | null>;
  readPage(token: string, id: string): Promise<StoredRecord | null>;
  readProduct(token: string, id: string): Promise<StoredRecord | null>;
  writeProduct(token: string, id: string, data: Record<string, unknown>, expected?: null): Promise<void>;
  removeProduct(token: string, id: string): Promise<void>;
};

function jpegBytes(value: unknown): Buffer | null {
  if (typeof value !== "string" || !value.startsWith("data:image/jpeg;base64,")) return null;
  const bytes = Buffer.from(value.slice(23), "base64");
  return bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
}
const imageHost = (value: unknown): value is string => { try { const url = new URL(String(value)); return url.protocol === "https:" && url.hostname === "cdn.imweb.me" && !/["'<>\s]/.test(String(value)); } catch { return false; } };
const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function productFields(source: WorkSource, settings: PageSettings, unitCode: string, category: string, sheets: string[]) {
  const { work, decision, user } = source;
  const artist = String(user.artistName || user.displayName || "").trim();
  const cost = settings.shippingCost ? `${settings.shippingCost.toLocaleString("en-US")}원` : "무료";
  return {
    productBaseInfo: {
      status: "nosale", productType: "normal",
      unitShopProductInfo: [{
        unitCode, productName: artist ? `${decision.title} — ${artist}` : decision.title,
        summaryDescription: [artist, work.year, work.medium].filter(Boolean).join(" · "),
        description: sheets.map((url, index) => `<p style="margin:0"><img src="${escape(url)}" alt="${escape(`${decision.title} 상세 이미지 ${index + 1}`)}" style="display:block;width:100%;max-width:860px;margin:0 auto"></p>`).join(""),
      }],
      stock: 1, isUseStock: "Y", isUnlimitedStock: "N",
      productInfoNoticeType: "otherGoods",
      productInfoNotice: { productName: decision.title, manufacturer: artist || "UNFRAME", manufactureCountry: settings.country, warranty: "관련 법 및 소비자분쟁해결기준에 따릅니다.", director: "UNFRAME 스토어 고객센터" },
    },
    productClassificationInfo: { categories: [category], maker: artist || undefined, brand: "UNFRAME" },
    productPriceInfo: [{ unitCode, price: decision.price, originalPrice: decision.price }],
    productDiscountInfo: [{ unitCode, coupon: "N", point: "Y", shoppingGroup: "N", givePointType: "individual", pointCriteria: { givePointValueType: "percent", givePointValue: pointRewardPercent } }],
    productShippingSettingInfo: [{ unitCode, useShippingNoticeTemplate: "N", notice: `작가가 직접 보내는 작품입니다. 배송 방법: ${shippingLabels[settings.shippingMethod].ko} · 배송비: ${cost}` }],
    productEtcInfo: { maximumPurchaseQuantity: 1, maximumPurchaseQuantityType: "order" },
    productExhibitionInfo: [{ unitCode, isDisplay: "N" }],
  };
}

export async function handleProduct(token: string | undefined, body: unknown, deps: ProductDeps): Promise<{ status: number; body: ProductBody }> {
  const fail = (status: number, error: ProductError, detail?: string) => ({ status, body: { error, ...(detail && { detail }) } });
  if (!token) return fail(401, "sign_in");
  let uid: string;
  try { uid = (await deps.verifyToken(token)).uid; } catch { return fail(401, "sign_in"); }
  const admin = await deps.readAdmin(token, uid);
  if (admin?.active !== true || admin.role !== "super_admin") return fail(403, "forbidden");
  const { clientId, clientSecret, redirectUri } = deps.config;
  if (!clientId || !clientSecret || !redirectUri) return fail(503, "not_configured");
  const input = (body ?? {}) as Record<string, unknown>;

  try {
    const linked = await deps.readConnection(token);
    if (!linked || linked.status !== "linked") return fail(409, "not_linked");
    const fresh = await freshTokens(token, linked, { clientId, clientSecret, redirectUri }, deps);
    if ("relink" in fresh) return fail(409, "relink", fresh.relink);
    const { accessToken } = fresh.tokens;

    if (input.action === "image") {
      const bytes = jpegBytes(input.file);
      if (!bytes) return fail(400, "bad_request");
      return { status: 200, body: { url: await deps.uploadImage(accessToken, bytes, "detail.jpg") } };
    }
    if (input.action !== "options" && input.action !== "create") return fail(400, "bad_request");
    const units = await deps.readUnits(accessToken);
    const unit = units.find((item) => item.currency === "KRW") || units[0];
    if (!unit) return fail(502, "imweb");
    const categories = await deps.readCategories(accessToken, unit.unitCode);
    if (input.action === "options") return { status: 200, body: { categories } };

    const sheets = Array.isArray(input.sheets) ? input.sheets : [], covers = (Array.isArray(input.covers) ? input.covers : []).map(jpegBytes);
    if (!sheets.length || sheets.length > 8 || !sheets.every(imageHost) || !covers.length || covers.length > 5 || covers.some((item) => !item) || !categories.some((item) => item.code === input.category)) return fail(400, "bad_request");
    const source = await deps.readWork(token, input.ownerUid, input.workId);
    if (!source) return fail(409, "not_confirmed");
    const page = await deps.readPage(token, source.id);
    if (page?.data.status !== "ready") return fail(409, "not_ready");
    const product = productFields(source, cleanSettings(page.data.settings), unit.unitCode, String(input.category), sheets as string[]);
    const base = { ownerUid: source.decision.ownerUid, workId: source.work.id, createdBy: uid };
    // Claimed first, so a double click or a second window cannot list the work twice.
    try { await deps.writeProduct(token, source.id, { ...base, status: "creating", productNo: 0, productCode: "", updatedAt: new Date(deps.now()) }, null); } catch (error) {
      if (!(error instanceof RecordConflict)) throw error;
      const existing = await deps.readProduct(token, source.id);
      return existing?.data.status === "created" ? fail(409, "exists") : fail(409, "unsure");
    }
    let made: { productNo: number; productCode: string };
    try { made = await deps.createProduct(accessToken, product, covers as Buffer[]); } catch (error) {
      // Imweb refused it, so nothing was made. Anything else may have gone through.
      if (isImweb(error) && error.status < 500) { await deps.removeProduct(token, source.id); throw error; }
      return fail(502, "unsure", isImweb(error) ? error.message : undefined);
    }
    await deps.writeProduct(token, source.id, { ...base, status: "created", productNo: made.productNo, productCode: made.productCode, updatedAt: new Date(deps.now()) });
    return { status: 200, body: { productNo: made.productNo } };
  } catch (error) {
    if (!isImweb(error)) throw error;
    return fail(502, "imweb", [error.code, error.message].filter(Boolean).join(" · "));
  }
}
