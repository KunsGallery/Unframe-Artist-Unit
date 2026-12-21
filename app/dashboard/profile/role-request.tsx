"use client";

import { useState } from "react";
import { deleteField, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../../firebase-client";
import { tx, type Locale } from "../../i18n-shared";
import { accountTypes } from "../../account-types";
import type { UauAccountType } from "../../profile";

// The role is fixed at sign-up. Someone who really needs another one writes to
// UNFRAME here; an admin decides in /admin/access, and firestore.rules enforce it.
export function RoleRequest({ uid, role, requested, locale, token }: { uid: string; role: UauAccountType; requested?: UauAccountType | null; locale: Locale; token: () => Promise<string> }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<UauAccountType | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = (value: UauAccountType) => { const item = accountTypes.find((type) => type.value === value); return item ? tx(locale, item.en, item.ko) : value; };

  async function send() {
    if (!db || !next || note.trim().length < 5) return;
    setBusy(true); setFailed(false);
    try {
      await updateDoc(doc(db, "users", uid), { requestedAccountType: next, roleRequestNote: note.trim().slice(0, 600), roleRequestedAt: serverTimestamp() });
      // The notice mail is a courtesy; the question is already in the admin list.
      void fetch("/api/role-request", { method: "POST", headers: { authorization: `Bearer ${await token()}` } }).catch(() => undefined);
      setOpen(false); setNext(""); setNote("");
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  async function withdraw() {
    if (!db) return;
    setBusy(true); setFailed(false);
    try { await updateDoc(doc(db, "users", uid), { requestedAccountType: deleteField(), roleRequestNote: deleteField(), roleRequestedAt: deleteField() }); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <div className="profile-role">
    <div><span>{tx(locale, "Role", "역할")}</span><strong>{name(role)}</strong></div>
    <small>{tx(locale, "The role you chose at sign-up stays with your account.", "가입할 때 정한 역할은 바뀌지 않아요.")}</small>
    {requested ? <>
      <small role="status">{tx(locale, `UNFRAME is reading your question about becoming ${name(requested)}. Your role stays as it is until then.`, `‘${name(requested)}’ 역할 변경 문의를 UNFRAME이 확인하고 있어요. 그 전까지 지금 역할이 유지돼요.`)}</small>
      <button type="button" className="text-link" disabled={busy} onClick={() => void withdraw()}>{tx(locale, "Withdraw the question", "문의 취소")}</button>
    </> : !open && <button type="button" className="text-link profile-role-ask" onClick={() => setOpen(true)}>{tx(locale, "Need a different role? Ask UNFRAME", "역할 변경이 꼭 필요하면 관리자에게 문의")}</button>}
    {open && !requested && <div className="profile-role-form">
      <label>{tx(locale, "Role you need", "필요한 역할")}<select value={next} onChange={(event) => setNext(event.target.value as UauAccountType | "")}><option value="">{tx(locale, "Choose", "선택")}</option>{accountTypes.filter((item) => item.value !== role).map((item) => <option key={item.value} value={item.value}>{tx(locale, item.en, item.ko)}</option>)}</select></label>
      <label>{tx(locale, "Why do you need it?", "이유")}<textarea value={note} maxLength={600} rows={3} placeholder={tx(locale, "For example: I opened a gallery this year.", "예: 올해 갤러리를 열어서 갤러리로 활동하려고 해요.")} onChange={(event) => setNote(event.target.value)} /></label>
      {role === "artist" && <small>{tx(locale, "If UNFRAME approves, your artist tools close and your page leaves the artist list.", "승인되면 작가 도구가 닫히고, 작가 목록에서 페이지가 빠져요.")}</small>}
      <div className="profile-role-actions"><button type="button" className="button button-blue" disabled={!next || note.trim().length < 5 || busy} onClick={() => void send()}>{tx(locale, "Send to UNFRAME", "관리자에게 보내기")}</button><button type="button" className="button button-outline" disabled={busy} onClick={() => setOpen(false)}>{tx(locale, "Cancel", "취소")}</button></div>
    </div>}
    {failed && <small role="alert" className="form-error">{tx(locale, "Not sent. Please try again.", "처리하지 못했어요. 다시 시도해 주세요.")}</small>}
  </div>;
}
