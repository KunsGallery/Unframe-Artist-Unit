"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { hasWorkSize } from "../artist/artist-intake";
import { db } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";
import { activeSealTier } from "../membership-seal";
import type { ArtistSiteWork } from "../profile";
import { formatPrice, pricePatch, saleState, type SaleDecision } from "../work-sale";

export type WorkSaleContext = { paid: boolean; decisions: SaleDecision[] };

// The artist's paid status and UNFRAME's decisions. Both stay empty on an error,
// so a request then simply reads as waiting.
export function useWorkSale(uid?: string, slug?: string): WorkSaleContext {
  const [paid, setPaid] = useState(false);
  const [decisions, setDecisions] = useState<SaleDecision[]>([]);
  useEffect(() => {
    setPaid(false);
    if (!db || !uid || !slug) return;
    return onSnapshot(doc(db, "public_profiles", slug), (snapshot) => setPaid(snapshot.data()?.ownerUid === uid && Boolean(activeSealTier(snapshot.data()?.membership))), () => setPaid(false));
  }, [uid, slug]);
  useEffect(() => {
    setDecisions([]);
    if (!db || !uid) return;
    return onSnapshot(query(collection(db, "work_sales"), where("ownerUid", "==", uid)), (snapshot) => setDecisions(snapshot.docs.map((item) => item.data() as SaleDecision)), () => setDecisions([]));
  }, [uid]);
  return { paid, decisions };
}

export function WorkSaleFields({ work, sale, locale, onChange }: { work: ArtistSiteWork; sale: WorkSaleContext; locale: Locale; onChange: (patch: Partial<ArtistSiteWork>) => void }) {
  const decision = sale.decisions.find((item) => item.workId === work.id);
  const state = saleState(work, decision);
  const closed = work.saleStatus === "sold" || work.saleStatus === "not-for-sale";
  const sized = hasWorkSize(work);
  const hint = !sale.paid ? tx(locale, "Store sales are open to paid members.", "스토어 판매 신청은 유료 멤버십 작가에게 열려 있어요.")
    : closed ? tx(locale, "Only works marked available can be requested.", "판매 가능한 작품만 신청할 수 있어요.")
    : !work.salePrice ? tx(locale, "Enter a price first.", "가격을 먼저 적어 주세요.")
    : !sized ? tx(locale, "Enter the height and width first.", "세로·가로 크기를 먼저 넣어 주세요.")
    : state === "confirmed" ? tx(locale, "UNFRAME confirmed this work for sale. Changing the price, title or image needs a new check.", "UNFRAME이 판매를 확인했어요. 가격·제목·사진을 바꾸면 다시 확인해요.")
    : state === "returned" ? tx(locale, `Please check again: ${decision?.note || "contact UNFRAME"}`, `다시 봐 주세요: ${decision?.note || "UNFRAME에 문의해 주세요"}`)
    : state === "requested" ? tx(locale, "Once saved, UNFRAME checks it before it goes on sale.", "저장하면 UNFRAME이 확인한 뒤 판매를 시작해요.")
    : tx(locale, "UNFRAME makes the final check.", "최종 확인은 UNFRAME이 해요.");
  return <div className="work-sale-fields">
    <label className="work-sale-price">{tx(locale, "Price (KRW, optional)", "희망 가격 (원, 선택)")}<input inputMode="numeric" autoComplete="off" value={formatPrice(work.salePrice)} onChange={(event) => onChange(pricePatch(event.target.value))} placeholder="1,200,000" /></label>
    <small>{tx(locale, "Only you and UNFRAME see the price. It is not shown on your public page.", "가격은 나와 UNFRAME만 볼 수 있어요. 공개 페이지에는 나오지 않아요.")}</small>
    <label className="work-sale-request"><input type="checkbox" checked={Boolean(work.saleRequested)} disabled={!work.saleRequested && (!sale.paid || closed || !work.salePrice || !sized)} onChange={(event) => onChange({ saleRequested: event.target.checked })} />{tx(locale, "I want to sell this work in the UNFRAME store", "UNFRAME 스토어에서 판매하고 싶어요")}</label>
    <small className={`work-sale-state is-${state}`}>{hint}</small>
    {state === "confirmed" && <Link className="text-link" href={`/dashboard/store-page?work=${encodeURIComponent(work.id)}`}>{tx(locale, "Make the store page", "스토어 상세페이지 만들기")}</Link>}
  </div>;
}
