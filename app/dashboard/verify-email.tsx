"use client";

import { useEffect, useState } from "react";
import { sendEmailVerification, type User } from "firebase/auth";
import { auth } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";

/** Asks for confirmation of an email address, and notices when it has been done in another tab. */
export function VerifyEmail({ user, locale, onVerified }: { user: User; locale: Locale; onVerified: () => void }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [verified, setVerified] = useState(user.emailVerified);

  useEffect(() => {
    if (verified) return;
    const check = () => void (async () => {
      await user.reload();
      if (!user.emailVerified) return;
      await user.getIdToken(true);
      setVerified(true);
      onVerified();
    })().catch(() => undefined);
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [user, verified, onVerified]);

  async function send() {
    setState("sending");
    try {
      if (auth) auth.languageCode = locale;
      await sendEmailVerification(user);
      setState("sent");
    } catch { setState("failed"); }
  }

  if (verified || !user.email) return null;
  return <section className="verify-email">
    <div><strong>{tx(locale, "Confirm your email address", "이메일 주소를 확인해 주세요")}</strong>
      <p>{tx(locale, `Open the link we sent to ${user.email}. Inquiry emails and receipts start after that.`, `${user.email}로 보낸 메일의 링크를 눌러 주세요. 확인한 뒤부터 문의 메일을 받을 수 있어요.`)}</p>
      {state === "sent" && <p role="status">{tx(locale, "Sent. Check your spam folder too.", "다시 보냈어요. 스팸함도 확인해 주세요.")}</p>}
      {state === "failed" && <p role="alert">{tx(locale, "Not sent. Please try again in a few minutes.", "보내지 못했어요. 몇 분 뒤 다시 시도해 주세요.")}</p>}
    </div>
    <button type="button" className="button button-outline" disabled={state === "sending" || state === "sent"} onClick={() => void send()}>{tx(locale, "Send again", "메일 다시 보내기")}</button>
  </section>;
}
