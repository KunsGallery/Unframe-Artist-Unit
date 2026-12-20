"use client";

import { useState } from "react";
import type { User } from "firebase/auth";
import { Mail } from "lucide-react";
import { MetaLine } from "../components";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { mailTestScenarios } from "../mail-test-scenarios";

type Result = { ok: boolean; text: string };

// Rendered inside AdminClient after its admin check. The API checks again.
export default function MailTestPanel({ user }: { user: Pick<User, "getIdToken"> }) {
  const { locale } = useLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});

  async function send(scenario: string) {
    setBusy(scenario);
    let result: Result;
    try {
      const response = await fetch("/api/admin/mail-test", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ scenario }),
      });
      const body = await response.json().catch(() => ({})) as { to?: string; error?: string; missing?: string[] };
      const time = new Date().toLocaleTimeString(locale === "ko" ? "ko-KR" : "en-GB");
      if (response.ok) result = { ok: true, text: tx(locale, `Sent to ${body.to} · ${time}`, `${body.to}로 보냈습니다 · ${time}`) };
      else if (body.missing?.length) result = { ok: false, text: tx(locale, `Missing in Netlify: ${body.missing.join(", ")}`, `Netlify 환경 변수가 없습니다: ${body.missing.join(", ")}`) };
      else result = { ok: false, text: tx(locale, `Not sent · ${body.error || response.status}`, `보내지 못했습니다 · ${body.error || response.status}`) };
    } catch {
      result = { ok: false, text: tx(locale, "Not sent. Check your connection.", "보내지 못했습니다. 연결을 확인해 주세요.") };
    }
    setResults((current) => ({ ...current, [scenario]: result }));
    setBusy(null);
  }

  return <section id="mail-test" className="admin-mail-test">
    <div className="admin-section-head"><div><MetaLine>{tx(locale, "EMAIL", "이메일")}</MetaLine><h2>{tx(locale, "Send test mail", "테스트 메일 보내기")}</h2></div></div>
    <p className="admin-mail-test-copy">{tx(locale, "Sends the real template with sample content to the team address only. No inquiry is saved.", "실제 메일 양식에 예시 내용을 넣어 운영팀 주소로만 보냅니다. 문의 기록은 남지 않습니다.")}</p>
    {mailTestScenarios.map((item) => {
      const result = results[item.id];
      const label = tx(locale, item.en, item.ko);
      return <div className="admin-mail-test-row" key={item.id}>
        <div><strong>{label}</strong><small>{tx(locale, item.noteEn, item.noteKo)}</small><p role="status" className={result && !result.ok ? "is-error" : undefined}>{result?.text}</p></div>
        <button type="button" className="button button-quiet" disabled={busy !== null} aria-label={tx(locale, `Send test: ${item.en}`, `${item.ko} 테스트 발송`)} onClick={() => void send(item.id)}><Mail size={14} /> {busy === item.id ? tx(locale, "Sending…", "보내는 중…") : tx(locale, "Send test", "테스트 발송")}</button>
      </div>;
    })}
  </section>;
}
