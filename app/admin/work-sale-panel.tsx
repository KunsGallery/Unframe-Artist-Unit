"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { Check, Undo2 } from "lucide-react";
import { formatWorkSize } from "../artist/artist-intake";
import { MetaLine } from "../components";
import { inviteStore } from "../invites/store";
import { db } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";
import { createNotification } from "../notifications";
import { formatPrice, saleDecisionId, saleRows, settlement, type SaleDecision, type SaleRow } from "../work-sale";

type Loose = { id: string; [key: string]: unknown };
const order = { requested: 0, returned: 1, confirmed: 2, none: 3 };

// Rendered inside AdminClient. Firestore rules let only reviewers write a decision.
export default function WorkSalePanel({ users, profiles, canReview, adminUid, locale }: { users: Loose[]; profiles: Loose[]; canReview: boolean; adminUid: string; locale: Locale }) {
  const [decisions, setDecisions] = useState<SaleDecision[]>([]);
  const [pages, setPages] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "work_sales"), (snapshot) => setDecisions(snapshot.docs.map((item) => item.data() as SaleDecision)), () => setMessage({ ok: false, text: tx(locale, "Sale records could not be loaded. The new Firestore rules may not be live yet.", "판매 확인 기록을 불러오지 못했습니다. 새 Firestore 규칙이 아직 적용되지 않았을 수 있습니다.") }));
  }, [locale]);

  useEffect(() => {
    if (!db) return;
    const note = (key: string, label: (data: Loose) => string) => onSnapshot(collection(db!, key), (snapshot) => setPages((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([id]) => !id.startsWith(`${key}/`))), ...Object.fromEntries(snapshot.docs.map((item) => [`${key}/${item.id}`, label(item.data() as Loose)])) })), () => undefined);
    const stops = [note("work_pages", (data) => String(data.status)), note("store_products", (data) => String(data.status))];
    return () => stops.forEach((stop) => stop());
  }, []);

  // Invited accounts can ask to sell while their 30 days of member tools are open.
  const [trialUids, setTrialUids] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!db) return;
    void inviteStore(db).activePasses().then((uids) => setTrialUids(new Set(uids))).catch(() => setTrialUids(new Set()));
  }, []);

  const rows = useMemo(() => saleRows(users, profiles, decisions, trialUids).sort((a, b) => order[a.state] - order[b.state]), [users, profiles, decisions, trialUids]);
  const waiting = rows.filter((row) => row.state === "requested").length;

  async function decide(row: SaleRow, status: SaleDecision["status"]) {
    if (!db || !canReview || !row.work.salePrice) return;
    const id = saleDecisionId(row.ownerUid, row.work.id);
    const note = status === "returned" ? (notes[id] || "").trim() : "";
    setBusy(id); setMessage(null);
    try {
      const decision: SaleDecision = { ownerUid: row.ownerUid, workId: row.work.id, status, price: row.work.salePrice, title: row.work.title, imageUrl: row.work.imageUrl || "", note };
      await setDoc(doc(db, "work_sales", id), { ...decision, decidedBy: adminUid, decidedAt: serverTimestamp() });
    } catch {
      setMessage({ ok: false, text: tx(locale, "Not saved. Please try again.", "저장하지 못했습니다. 다시 시도해 주세요.") });
      setBusy("");
      return;
    }
    const done = status === "confirmed" ? tx(locale, `Confirmed “${row.work.title}”.`, `‘${row.work.title}’ 판매를 확인했습니다.`) : tx(locale, `Returned “${row.work.title}” to the artist.`, `‘${row.work.title}’을(를) 작가에게 돌려보냈습니다.`);
    try {
      await createNotification({ recipientUid: row.ownerUid, type: "Store sale", href: status === "confirmed" ? `/dashboard/store-page?work=${encodeURIComponent(row.work.id)}` : `/dashboard/works?edit=${encodeURIComponent(row.work.id)}`, title: status === "confirmed" ? `‘${row.work.title}’ 스토어 판매가 확인됐어요` : `‘${row.work.title}’ 판매 신청을 다시 봐 주세요`, body: status === "confirmed" ? `확인한 가격은 ${formatPrice(row.work.salePrice)}원이에요. 이제 스토어 상세페이지를 만들어 주세요.` : note });
      setMessage({ ok: true, text: done });
    } catch {
      setMessage({ ok: false, text: `${done} ${tx(locale, "The artist's notification was not sent.", "작가에게 알림은 보내지 못했습니다.")}` });
    }
    setBusy("");
  }

  const labels = { requested: tx(locale, "Waiting", "확인 대기"), returned: tx(locale, "Returned", "돌려보냄"), confirmed: tx(locale, "Confirmed", "확인 완료"), none: "" };
  return <section id="work-sales" className="admin-work-sales">
    <div className="admin-section-head"><div><MetaLine>{tx(locale, "STORE", "스토어")}</MetaLine><h2>{tx(locale, "Work sale requests", "작품 판매 신청")}</h2></div><span>{tx(locale, `${waiting} waiting`, `대기 ${waiting}건`)}</span></div>
    <p className="admin-mail-test-copy">{tx(locale, "Works paying artists asked to sell. After you confirm one, the artist checks its store page, then you create the product.", "유료 멤버십 작가가 판매를 신청한 작품입니다. 판매를 확인하면 작가가 상세페이지를 확인하고, 그다음 여기서 스토어 상품을 만듭니다.")}</p>
    {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "work-sale-message" : "work-sale-message is-error"}>{message.text}</p>}
    {!rows.length && <p className="admin-work-sale-empty">{tx(locale, "No requests yet.", "아직 신청한 작품이 없습니다.")}</p>}
    {rows.map((row) => {
      const id = saleDecisionId(row.ownerUid, row.work.id);
      const image = row.work.thumbnailImageUrl || row.work.imageUrl;
      const note = notes[id] || "";
      return <article className="admin-work-sale-row" key={id}>
        {image ? <img src={image} alt="" loading="lazy" /> : <span className="admin-work-sale-blank" />}
        <div className="admin-work-sale-copy"><small className={`is-${row.state}`}>{labels[row.state]}</small><strong>{row.work.title}</strong><span>{[row.artistName, row.work.year, row.work.medium, formatWorkSize(row.work) || row.work.dimensions].filter(Boolean).join(" · ")}</span><b>{formatPrice(row.work.salePrice)}{tx(locale, " KRW", "원")}</b>{row.state === "confirmed" && row.work.salePrice && <span>{tx(locale, `To the artist when sold: ${formatPrice(settlement(row.work.salePrice).artistGets)} KRW + shipping`, `판매되면 작가에게 ${formatPrice(settlement(row.work.salePrice).artistGets)}원 + 배송비`)}</span>}{row.state === "returned" && row.decision?.note && <span>{row.decision.note}</span>}</div>
        {canReview && <div className="admin-work-sale-actions">
          {row.state === "confirmed" && <><Link className="button button-blue" href={`/admin/store-page?owner=${encodeURIComponent(row.ownerUid)}&work=${encodeURIComponent(row.work.id)}`}>{tx(locale, "Store page", "상세페이지 · 상품")}</Link><small>{pages[`store_products/${id}`] === "created" ? tx(locale, "In the store", "스토어에 등록됨") : pages[`store_products/${id}`] ? tx(locale, "Check Imweb", "아임웹에서 확인 필요") : pages[`work_pages/${id}`] === "ready" ? tx(locale, "Page checked. Create the product.", "작가 확인 완료. 상품을 만들 차례입니다.") : pages[`work_pages/${id}`] ? tx(locale, "The artist is writing", "작가가 작성 중") : tx(locale, "No page yet", "아직 시작 전")}</small></>}
          {row.state !== "confirmed" && <button type="button" className="button button-blue" disabled={busy !== ""} onClick={() => void decide(row, "confirmed")}><Check size={14} /> {tx(locale, "Confirm sale", "판매 확인")}</button>}
          {row.state !== "returned" && <><input value={note} maxLength={300} aria-label={tx(locale, `Reason for returning ${row.work.title}`, `${row.work.title} 돌려보내는 이유`)} placeholder={tx(locale, "Reason to return", "돌려보내는 이유")} onChange={(event) => setNotes((current) => ({ ...current, [id]: event.target.value }))} /><button type="button" className="button button-quiet" disabled={busy !== "" || !note.trim()} onClick={() => void decide(row, "returned")}><Undo2 size={14} /> {tx(locale, "Return", "돌려보내기")}</button></>}
        </div>}
      </article>;
    })}
  </section>;
}
