"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx, type Locale } from "../../i18n-shared";
import type { ImwebBody } from "../../server/imweb-connection-handler";

const siteCodeKey = "uau-imweb-site-code";

function errorText(locale: Locale, body: ImwebBody) {
  const detail = body.detail ? ` (${body.detail})` : "";
  switch (body.error) {
    case "sign_in": return tx(locale, "Please sign in again.", "다시 로그인해 주세요.");
    case "forbidden": return tx(locale, "Only a super admin can manage the store connection.", "스토어 연결은 최고 관리자만 할 수 있습니다.");
    case "not_configured": return tx(locale, `Missing in Netlify: ${body.missing?.join(", ")}`, `Netlify에 이 값이 없습니다: ${body.missing?.join(", ")}`);
    case "expired": return tx(locale, "The sign-in took too long. Start again.", "연결 시간이 지났습니다. 처음부터 다시 연결해 주세요.");
    case "not_linked": return tx(locale, "No store is connected.", "연결된 스토어가 없습니다.");
    case "relink": return tx(locale, `The saved connection no longer works. Connect again.${detail}`, `저장된 연결을 더 쓸 수 없습니다. 다시 연결해 주세요.${detail}`);
    case "bad_request": return tx(locale, "Check the site code.", "사이트 코드를 확인해 주세요.");
    default: return tx(locale, `Imweb did not accept the request.${detail}`, `아임웹에서 처리하지 못했습니다.${detail}`);
  }
}

export function ImwebAdmin() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const [connection, setConnection] = useState<ImwebBody["connection"]>();
  const [siteCode, setSiteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const opened = useRef(false);

  const send = useCallback(async (action: string, extra: Record<string, string> = {}): Promise<ImwebBody | null> => {
    if (!user) return null;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/imweb/connection", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ action, ...extra }) });
      const body = await response.json() as ImwebBody;
      if (body.error) setMessage({ ok: false, text: errorText(locale, body) });
      if (body.connection !== undefined) setConnection(body.connection);
      return body;
    } catch {
      setMessage({ ok: false, text: tx(locale, "Not done. Check your internet connection.", "처리하지 못했습니다. 인터넷 연결을 확인해 주세요.") });
      return null;
    } finally { setBusy(false); }
  }, [user, locale]);

  // Imweb opens this page with ?siteCode=…; keep it through a sign-in.
  useEffect(() => {
    const given = new URLSearchParams(window.location.search).get("siteCode");
    if (given) sessionStorage.setItem(siteCodeKey, given);
    setSiteCode(given || sessionStorage.getItem(siteCodeKey) || "");
  }, []);

  useEffect(() => {
    if (!user || opened.current) return;
    opened.current = true;
    const result = new URLSearchParams(window.location.search).get("result");
    if (result) window.history.replaceState(null, "", "/admin/imweb");
    void (async () => {
      if (result === "ready") {
        const body = await send("finish");
        if (body && !body.error) { sessionStorage.removeItem(siteCodeKey); setMessage({ ok: true, text: tx(locale, "The store is connected.", "스토어가 연결되었습니다.") }); return; }
        const failed = body?.error ? errorText(locale, body) : null;
        await send("status");
        if (failed) setMessage({ ok: false, text: failed });
        return;
      }
      await send("status");
      if (result === "state") setMessage({ ok: false, text: errorText(locale, { error: "expired" }) });
      if (result === "denied") setMessage({ ok: false, text: tx(locale, "Imweb did not approve the connection.", "아임웹에서 연결을 허용하지 않았습니다.") });
    })();
  }, [user, send, locale]);

  async function connect() {
    const body = await send("start", { siteCode: siteCode.trim() || connection?.siteCode || "" });
    if (body?.url) window.location.assign(body.url);
  }

  async function check() {
    const body = await send("check");
    if (body && !body.error) setMessage({ ok: true, text: tx(locale, "The connection works.", "정상으로 연결되어 있습니다.") });
  }

  async function unlink() {
    if (!window.confirm(tx(locale, "Disconnect the store? U.A.U will no longer be able to add products. Existing products stay.", "스토어 연결을 해제할까요? U.A.U에서 상품을 등록할 수 없게 됩니다. 이미 등록한 상품은 그대로 남습니다."))) return;
    const body = await send("unlink");
    if (body && !body.error) setMessage({ ok: true, text: tx(locale, "The store is disconnected.", "스토어 연결을 해제했습니다.") });
  }

  if (loading) return <main className="admin-page"><div className="auth-guard">{tx(locale, "Checking administrator access…", "관리자 권한을 확인하고 있습니다…")}</div></main>;
  if (!user) return <main className="admin-page"><div className="admin-denied"><h1>{tx(locale, "Sign in first.", "먼저 로그인해 주세요.")}</h1><p>{tx(locale, "Then open this page again to finish connecting.", "로그인한 뒤 이 페이지를 다시 열면 이어서 연결할 수 있습니다.")}</p><Link className="button button-blue" href="/login">{tx(locale, "Sign in", "로그인")}</Link></div></main>;

  return <main className="admin-page"><div className="page-wrap admin-imweb">
    <Link className="back-link" href="/admin"><ArrowLeft size={14} /> {tx(locale, "Admin", "관리자")}</Link>
    <h1>{tx(locale, "Imweb store connection", "아임웹 스토어 연결")}</h1>
    <p>{tx(locale, "Lets U.A.U add confirmed works to the UNFRAME store. It cannot read orders or members.", "확정된 작품을 언프레임 스토어 상품으로 등록하기 위한 연결입니다. 주문과 회원 정보는 볼 수 없습니다.")}</p>
    {connection ? <dl>
      <div><dt>{tx(locale, "Store", "스토어")}</dt><dd>{connection.siteName || "—"}</dd></div>
      <div><dt>{tx(locale, "Site code", "사이트 코드")}</dt><dd>{connection.siteCode}</dd></div>
      <div><dt>{tx(locale, "Status", "상태")}</dt><dd>{connection.status === "linked" ? tx(locale, "Connected", "연결됨") : tx(locale, "Not finished. Press Check connection.", "마무리 전입니다. 연결 확인을 눌러 주세요.")}</dd></div>
    </dl> : <label>{tx(locale, "Site code", "사이트 코드")}<input value={siteCode} onChange={(event) => setSiteCode(event.target.value)} placeholder="S2025…" autoComplete="off" spellCheck={false} /><small>{tx(locale, "Filled in when you open this page from Imweb.", "아임웹에서 연동하기를 누르면 자동으로 채워집니다.")}</small></label>}
    <p role="status" className={message && !message.ok ? "is-error" : "is-ok"}>{busy ? tx(locale, "Working…", "처리하는 중…") : message?.text}</p>
    <div className="admin-imweb-actions">
      {connection && <button type="button" className="button button-blue" disabled={busy} onClick={() => void check()}>{tx(locale, "Check connection", "연결 확인")}</button>}
      <button type="button" className={`button ${connection ? "button-quiet" : "button-blue"}`} disabled={busy || (!connection && !siteCode.trim())} onClick={() => void connect()}>{connection ? tx(locale, "Connect again", "다시 연결") : tx(locale, "Connect store", "스토어 연결")}</button>
      {connection && <button type="button" className="button button-quiet" disabled={busy} onClick={() => void unlink()}>{tx(locale, "Disconnect", "연결 해제")}</button>}
    </div>
  </div></main>;
}
