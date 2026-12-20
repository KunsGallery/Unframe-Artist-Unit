"use client";

import { useState } from "react";
import { deleteField, doc, updateDoc } from "firebase/firestore";
import { db } from "../../firebase-client";
import { tx, type Locale } from "../../i18n-shared";
import { accountTypes, type UauAccountType } from "../../profile";

// The role is fixed at sign-up. The owner can only ask for another one; an
// admin changes it in /admin/access, and firestore.rules enforces the same.
export function RoleRequest({ uid, role, requested, locale }: { uid: string; role: UauAccountType; requested?: UauAccountType | null; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<UauAccountType | "">("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = (value: UauAccountType) => { const item = accountTypes.find((type) => type.value === value); return item ? tx(locale, item.en, item.ko) : value; };

  async function write(value: UauAccountType | null) {
    if (!db) return;
    setBusy(true);
    setFailed(false);
    try { await updateDoc(doc(db, "users", uid), { requestedAccountType: value ?? deleteField() }); setOpen(false); setNext(""); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <div className="profile-role">
    <div><span>{tx(locale, "Role", "역할")}</span><strong>{name(role)}</strong>
      {requested ? <button type="button" className="text-link" disabled={busy} onClick={() => void write(null)}>{tx(locale, "Cancel request", "요청 취소")}</button>
        : !open && <button type="button" className="text-link" onClick={() => setOpen(true)}>{tx(locale, "Request a change", "역할 변경 요청")}</button>}</div>
    {requested && <small role="status">{tx(locale, `UNFRAME is checking your request to change to ${name(requested)}. Your current role stays until then.`, `‘${name(requested)}’(으)로 바꾸는 요청을 UNFRAME이 확인하고 있어요. 그 전까지 지금 역할이 유지돼요.`)}</small>}
    {open && !requested && <div className="profile-role-form"><label>{tx(locale, "New role", "바꿀 역할")}<select value={next} onChange={(event) => setNext(event.target.value as UauAccountType | "")}><option value="">{tx(locale, "Choose", "선택")}</option>{accountTypes.filter((item) => item.value !== role).map((item) => <option key={item.value} value={item.value}>{tx(locale, item.en, item.ko)}</option>)}</select></label><button type="button" className="button button-blue" disabled={!next || busy} onClick={() => next && void write(next)}>{tx(locale, "Send request", "요청 보내기")}</button><button type="button" className="button button-outline" disabled={busy} onClick={() => setOpen(false)}>{tx(locale, "Cancel", "취소")}</button>
      {role === "artist" && <small>{tx(locale, "Once approved, your artist tools close and your page leaves the artist list.", "승인되면 작가 도구가 닫히고, 작가 목록에서 페이지가 빠져요.")}</small>}</div>}
    {failed && <small role="alert" className="form-error">{tx(locale, "Not sent. Please try again.", "처리하지 못했어요. 다시 시도해 주세요.")}</small>}
  </div>;
}
