"use client";

import { useEffect, useState, type RefObject } from "react";
import { deleteDoc, doc } from "firebase/firestore";
import { db } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";
import type { ProductBody } from "../server/imweb-product-handler";
import { formatPrice, parsePrice, saleFeePercent, settlement } from "../work-sale";
import { canvas, loadImage } from "./mockups";
import { shippingLabels, type PageImages, type PageSettings, type StoreProduct } from "./model";
import { canExport, exportSheets } from "./render";

async function coverImage(src: string) {
  const image = await loadImage(src), scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  const { element, context } = canvas(image.naturalWidth * scale, image.naturalHeight * scale);
  context.drawImage(image, 0, 0, element.width, element.height);
  return element.toDataURL("image/jpeg", 0.88);
}

function problem(locale: Locale, body: ProductBody) {
  const detail = body.detail ? ` (${body.detail})` : "";
  switch (body.error) {
    case "sign_in": return tx(locale, "Please sign in again.", "다시 로그인해 주세요.");
    case "forbidden": return tx(locale, "Only a super admin can create store products.", "스토어 상품은 최고 관리자만 만들 수 있습니다.");
    case "not_configured": case "not_linked": case "relink": return tx(locale, `The store is not connected. Reconnect it on the Imweb page.${detail}`, `스토어 연결이 끊겨 있습니다. 아임웹 스토어 연결 화면에서 다시 연결해 주세요.${detail}`);
    case "not_confirmed": return tx(locale, "The price, title or photo changed. Confirm the sale again first.", "가격·제목·사진이 바뀌었습니다. 판매 확인을 먼저 다시 해 주세요.");
    case "not_ready": return tx(locale, "The page has not been marked as checked.", "아직 확인 완료가 되지 않은 페이지입니다.");
    case "exists": return tx(locale, "This work already has a store product.", "이미 스토어 상품이 있는 작품입니다.");
    case "unsure": return tx(locale, `Imweb did not answer clearly. Look in Imweb's product list before trying again.${detail}`, `아임웹의 답을 확실히 받지 못했습니다. 다시 만들기 전에 아임웹 상품 목록에 이 작품이 있는지 확인해 주세요.${detail}`);
    default: return tx(locale, `Imweb did not accept the product.${detail}`, `아임웹에서 처리하지 못했습니다.${detail}`);
  }
}

const won = (value: number, locale: Locale) => `${value.toLocaleString("en-US")}${tx(locale, " KRW", "원")}`;

/** What to send the artist once the work sells. Amounts are before tax. */
function SettlementCalculator({ price, shippingCost, locale }: { price: number; shippingCost: number; locale: Locale }) {
  const [shipping, setShipping] = useState<number>();
  const [points, setPoints] = useState(0);
  const cost = shipping ?? shippingCost;
  const sum = settlement(price, cost, points);
  return <section className="store-page-block">
    <h2>{tx(locale, "Payment to the artist", "작가 송금 계산")}</h2>
    <label>{tx(locale, "Shipping the buyer paid (KRW)", "구매자가 낸 배송비 (원)")}<input inputMode="numeric" value={cost ? formatPrice(cost) : ""} placeholder="0" onChange={(event) => setShipping(parsePrice(event.target.value) ?? 0)} /></label>
    <label>{tx(locale, "Points the buyer used (KRW)", "구매자가 쓴 적립금 (원)")}<input inputMode="numeric" value={points ? formatPrice(points) : ""} placeholder="0" onChange={(event) => setPoints(Math.min(price, parsePrice(event.target.value) ?? 0))} /></label>
    <dl className="store-settlement">
      <div className="is-total"><dt>{tx(locale, "Send to the artist", "작가에게 보낼 돈")}</dt><dd>{won(sum.artistGets, locale)}</dd></div>
      <div><dt>{tx(locale, "Buyer pays", "구매자 결제")}</dt><dd>{won(sum.buyerPays, locale)}</dd></div>
      <div><dt>{tx(locale, `Commission ${saleFeePercent}%`, `판매 수수료 ${saleFeePercent}%`)}</dt><dd>{won(sum.fee, locale)}</dd></div>
      <div><dt>{tx(locale, "UNFRAME keeps, before payment fees", "UNFRAME 몫 (결제 수수료 내기 전)")}</dt><dd>{won(sum.unframeKeeps, locale)}</dd></div>
    </dl>
    <p className="store-page-hint">{tx(locale, "Work price minus commission, plus shipping. Points never reduce the artist's share. Before tax.", "작품가에서 수수료를 빼고 배송비를 더한 금액입니다. 적립금을 써도 작가 몫은 줄지 않습니다. 세금 처리 전 금액입니다.")}</p>
  </section>;
}

/** Super admin only: turns the checked page into a hidden, not-for-sale Imweb product. */
export function StoreProductPanel({ id, ownerUid, workId, price, settings, images, ready, product, frame, token, locale }: { id: string; ownerUid: string; workId: string; price: number; settings: PageSettings; images: PageImages | null; ready: boolean; product: StoreProduct | null; frame: RefObject<HTMLIFrameElement>; token: () => Promise<string>; locale: Locale }) {
  const [categories, setCategories] = useState<ProductBody["categories"]>();
  const [category, setCategory] = useState("");
  const [step, setStep] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(body: Record<string, unknown>): Promise<ProductBody> {
    const response = await fetch("/api/imweb/product", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
    return await response.json().catch(() => ({ error: "imweb" })) as ProductBody;
  }

  useEffect(() => {
    if (!ready || product || categories) return;
    let live = true;
    send({ action: "options" }).then((body) => { if (!live) return; if (body.error) setMessage({ ok: false, text: problem(locale, body) }); else setCategories(body.categories || []); }, () => { if (live) setMessage({ ok: false, text: problem(locale, {}) }); });
    return () => { live = false; };
    // The panel is mounted once per work; categories load when the page is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, product, categories]);

  async function create() {
    if (!frame.current || !images || !category) return;
    setMessage(null);
    let creating = false;
    try {
      setStep(tx(locale, "Drawing the pages…", "상세 이미지를 만드는 중…"));
      const files = await exportSheets(frame.current, (done, total) => setStep(tx(locale, `Drawing the pages… ${done}/${total}`, `상세 이미지를 만드는 중… ${done}/${total}`)));
      const sheets: string[] = [];
      for (const file of files) {
        setStep(tx(locale, `Uploading… ${sheets.length + 1}/${files.length}`, `아임웹에 이미지를 올리는 중… ${sheets.length + 1}/${files.length}`));
        const body = await send({ action: "image", file });
        if (!body.url) { setMessage({ ok: false, text: problem(locale, body) }); return; }
        sheets.push(body.url);
      }
      setStep(tx(locale, "Creating the product…", "상품을 만드는 중…"));
      const covers = await Promise.all([images.art, images.gallery, images.rooms[0]?.src].filter((src): src is string => Boolean(src)).map(coverImage));
      creating = true;
      const body = await send({ action: "create", ownerUid, workId, category, sheets, covers });
      setMessage(body.productNo ? { ok: true, text: tx(locale, "Created. It is hidden and not for sale yet.", "상품을 만들었습니다. 아직 숨김·판매 안 함 상태입니다.") } : { ok: false, text: problem(locale, body) });
    } catch {
      setMessage({ ok: false, text: creating ? problem(locale, { error: "unsure" }) : tx(locale, "The images could not be made. Check your connection and try again.", "이미지를 만들지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.") });
    } finally { setStep(""); }
  }

  async function forget() {
    if (!db || !window.confirm(tx(locale, "Clear this record so the product can be made again? Delete the old product in Imweb yourself first.", "이 기록을 지우고 상품을 다시 만들 수 있게 할까요? 아임웹에 예전 상품이 있으면 아임웹에서 먼저 지워 주세요."))) return;
    try { await deleteDoc(doc(db, "store_products", id)); setMessage(null); } catch { setMessage({ ok: false, text: tx(locale, "Not cleared.", "기록을 지우지 못했습니다.") }); }
  }

  const cost = settings.shippingCost ? `${formatPrice(settings.shippingCost)}${tx(locale, " KRW", "원")}` : tx(locale, "free", "무료");
  return <><section className="store-page-block">
    <h2>{tx(locale, "Store product", "스토어 상품")}</h2>
    {product?.status === "created" ? <>
      <p>{tx(locale, `Imweb product no. ${product.productNo}.`, `아임웹 상품 번호 ${product.productNo}번으로 만들었습니다.`)}</p>
      <ol><li>{tx(locale, `In Imweb, set shipping to ${cost} (${shippingLabels[settings.shippingMethod].en}).`, `아임웹에서 배송비를 ${cost}(${shippingLabels[settings.shippingMethod].ko})로 맞춰 주세요. 아임웹이 배송비 자동 입력을 지원하지 않습니다.`)}</li><li>{tx(locale, "Check the page, then switch it to on sale and visible.", "상세페이지를 확인한 뒤 판매 중·전시함으로 바꿔 주세요.")}</li></ol>
    </> : product ? <p>{problem(locale, { error: "unsure" })}</p> : <>
      <p>{tx(locale, `Price ${formatPrice(price)} KRW, one in stock. Created hidden and not for sale.`, `가격 ${formatPrice(price)}원, 재고 1점으로 만듭니다. 처음에는 숨김·판매 안 함 상태입니다.`)}</p>
      {!ready && <p className="store-page-hint">{tx(locale, "Available once the page is marked as checked.", "페이지가 ‘확인 완료’되면 만들 수 있습니다.")}</p>}
      {ready && !canExport() && <p className="store-page-hint">{tx(locale, "Use Chrome or Edge for this step.", "이 단계는 크롬이나 엣지에서 해 주세요.")}</p>}
      <label>{tx(locale, "Store category", "스토어 카테고리")}<select value={category} disabled={!categories?.length || Boolean(step)} onChange={(event) => setCategory(event.target.value)}><option value="">{!ready ? "—" : categories ? categories.length ? tx(locale, "Choose one", "골라 주세요") : tx(locale, "Add a category in Imweb first", "아임웹에서 카테고리를 먼저 만들어 주세요") : tx(locale, "Loading…", "불러오는 중…")}</option>{categories?.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
      <button type="button" className="button button-blue" disabled={!ready || !category || !images || Boolean(step) || !canExport()} onClick={() => void create()}>{step || tx(locale, "Create store product", "스토어 상품 만들기")}</button>
    </>}
    <p role="status" className={message && !message.ok ? "is-error" : "is-ok"}>{message?.text}</p>
    {product && <button type="button" className="text-link" onClick={() => void forget()}>{tx(locale, "Clear this record", "기록 지우고 다시 만들기")}</button>}
  </section>
  <SettlementCalculator price={price} shippingCost={settings.shippingCost} locale={locale} /></>;
}
