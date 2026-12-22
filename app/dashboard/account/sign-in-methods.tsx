"use client";

import { useState } from "react";
import { linkWithCredential, linkWithPopup, type User } from "firebase/auth";
import { tx, type Locale } from "../../i18n-shared";
import { naverCredential } from "../../login/naver-sign-in";
import { authProvider, socialProviders, type SocialProvider } from "../../login/providers";

/** Lets one account open with several services, so nobody ends up with two accounts. */
export function SignInMethods({ user, locale }: { user: User; locale: Locale }) {
  const [linked, setLinked] = useState(() => user.providerData.map((item) => item.providerId));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function connect(item: SocialProvider) {
    const name = tx(locale, item.en, item.ko);
    setBusy(true); setMessage(null);
    try {
      const { user: updated } = item.id === "oidc.naver" ? await linkWithCredential(user, await naverCredential()) : await linkWithPopup(user, authProvider(item.id));
      setLinked(updated.providerData.map((entry) => entry.providerId));
      setMessage({ ok: true, text: tx(locale, `${name} is connected.`, `${name} 로그인을 연결했어요.`) });
    } catch (caught) {
      const code = (caught as { code?: string }).code || "";
      if (!/popup-closed-by-user|cancelled-popup-request/.test(code)) setMessage({ ok: false, text: /credential-already-in-use|email-already-in-use/.test(code)
        ? tx(locale, `That ${name} account already belongs to another U.A.U account.`, `이 ${name} 계정은 이미 다른 U.A.U 계정에서 쓰고 있어요.`)
        : tx(locale, `${name} was not connected. Please try again.`, `${name} 로그인을 연결하지 못했어요. 다시 시도해 주세요.`) });
    } finally { setBusy(false); }
  }

  return <section className="sign-in-methods"><h2>{tx(locale, "Ways to sign in", "로그인 방법")}</h2>
    <ul>
      {linked.includes("password") && <li><span>{tx(locale, "Email and password", "이메일과 비밀번호")}</span><span>{tx(locale, "In use", "사용 중")}</span></li>}
      {socialProviders.map((item) => <li key={item.id}><span>{tx(locale, item.en, item.ko)}</span>{linked.includes(item.id) ? <span>{tx(locale, "In use", "사용 중")}</span> : <button type="button" className="button button-outline" disabled={busy} onClick={() => void connect(item)}>{tx(locale, "Connect", "연결하기")}</button>}</li>)}
    </ul>
    {message && <p role={message.ok ? "status" : "alert"}>{message.text}</p>}
  </section>;
}
