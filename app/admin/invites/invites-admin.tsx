"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { inviteRules, normalizeCode, validCode, type InviteCode } from "../../invites/model";
import { inviteStore } from "../../invites/store";

const editorRoles = ["super_admin", "editor", "curator"];
type T = (ko: string, en: string) => string;

export function InvitesAdmin() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const [role, setRole] = useState("checking");
  useEffect(() => {
    if (!db || !user) { setRole(loading ? "checking" : "none"); return; }
    return onSnapshot(doc(db, "admins", user.uid), s => setRole(s.exists() && s.data()?.active === true && editorRoles.includes(String(s.data()?.role)) ? String(s.data()?.role) : "none"), () => setRole("none"));
  }, [user, loading]);

  if (role === "checking") return <main className="admin-page"><div className="auth-guard">{t("관리자 권한을 확인하고 있습니다…", "Checking administrator access…")}</div></main>;
  if (role === "none") return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{t("편집 권한이 있는 관리자 전용입니다.", "Editors only.")}</h1><Link className="button button-quiet" href="/admin">{t("관리자 홈으로", "Back to admin")}</Link></div></main>;
  return <main className="admin-page page-wrap invites-admin">
    <Link className="text-link" href="/admin"><ArrowLeft size={14} /> {t("관리자 홈", "Admin home")}</Link>
    <h1>{t("초대코드", "Invite codes")}</h1>
    <p className="cv-card-note">{t(`친구 초대 오브(${inviteRules.referralOrbs}오브)는 /admin/programs의 자동 지급이 켜져 있으면 저절로 나가요. 여기서는 UNFRAME이 행사·홍보에 쓰는 초대코드를 만들어요.`, `Friend-invite Orbs are paid by the automatic payout in /admin/programs. Here UNFRAME makes campaign codes.`)}</p>
    <CodeManager t={t} />
  </main>;
}

function CodeManager({ t }: { t: T }) {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [form, setForm] = useState<InviteCode>({ code: "", label: "", active: true, maxUses: 100, uses: 0, endsOn: "" });
  const [message, setMessage] = useState("");
  const load = useCallback(async () => { if (db) setCodes(await inviteStore(db).codes().catch(() => [])); }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(code: InviteCode, isNew: boolean) {
    if (!db) return;
    if (!validCode(code.code)) { setMessage(t("코드는 영문 대문자·숫자·하이픈 5~24자로 넣어 주세요.", "Use 5–24 capitals, digits or hyphens.")); return; }
    try { await inviteStore(db).saveCode(code, isNew); setMessage(t("저장했어요.", "Saved.")); if (isNew) setForm({ ...form, code: "", label: "" }); await load(); }
    catch { setMessage(t("저장하지 못했어요. 이미 있는 코드이거나 권한이 없을 수 있어요.", "Couldn't save. The code may exist already, or check your access.")); }
  }
  return <section className="admin-tool">
    <h2>{t("초대코드", "Invite codes")}</h2>
    <p className="cv-card-note">{t(`코드로 가입한 새 계정(가입 ${inviteRules.newAccountDays}일 안)은 ${inviteRules.trialDays}일 동안 멤버 도구를 써요. 자동 결제는 없어요. 가입 링크: /invite?code=코드`, `New accounts (within ${inviteRules.newAccountDays} days) get ${inviteRules.trialDays} days of member tools. No auto payment. Link: /invite?code=CODE`)}</p>
    <form onSubmit={e => { e.preventDefault(); void save(form, true); }}>
      <label>{t("코드", "Code")}<input value={form.code} onChange={e => setForm({ ...form, code: normalizeCode(e.target.value) })} placeholder="UAU-OPEN" /></label>
      <label>{t("메모 (어디에 쓰는 코드인지)", "Note")}<input value={form.label} maxLength={80} onChange={e => setForm({ ...form, label: e.target.value })} /></label>
      <label>{t("최대 사용 수", "Max uses")}<input type="number" min={1} max={10000} value={form.maxUses} onChange={e => setForm({ ...form, maxUses: Number(e.target.value) })} /></label>
      <label>{t("마지막 날 (비우면 계속)", "Last day (blank = no end)")}<input type="date" value={form.endsOn} onChange={e => setForm({ ...form, endsOn: e.target.value })} /></label>
      <button type="submit" className="button button-blue">{t("코드 만들기", "Create code")}</button>
    </form>
    {codes.map(code => <div className="admin-notification-row" key={code.code}><span className={code.active ? "read-state" : "revoked-state"}>{code.active ? t("사용 중", "on") : t("멈춤", "off")}</span><div><strong>{code.code}</strong><small>{code.label} · {code.uses}/{code.maxUses}{code.endsOn ? ` · ~${code.endsOn}` : ""}</small></div><button type="button" onClick={() => void save({ ...code, active: !code.active }, false)}>{code.active ? t("멈추기", "Stop") : t("다시 켜기", "Turn on")}</button></div>)}
    {message && <p role="status">{message}</p>}
  </section>;
}
