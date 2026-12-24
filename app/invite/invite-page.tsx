"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { db } from "../firebase-client";
import { canRedeem, codeOpen, daysLeft, inviteRules, kstToday, normalizeCode, type Invite } from "../invites/model";
import { inviteStore } from "../invites/store";

type T = (ko: string, en: string) => string;
const savedRef = "uau-invite-ref", savedCode = "uau-invite-code";

export function InvitePage() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const [ref, setRef] = useState(""), [code, setCode] = useState("");
  const [referrer, setReferrer] = useState<{ slug: string; uid: string; name: string } | null>();
  const [invite, setInvite] = useState<Invite | null>();
  const [createdAt, setCreatedAt] = useState<Date | null>();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = (params.get("ref") || "").trim().toLowerCase();
    const value = fromUrl || window.localStorage.getItem(savedRef) || "";
    if (fromUrl) window.localStorage.setItem(savedRef, fromUrl);
    setRef(value);
    const codeFromUrl = normalizeCode(params.get("code") || "");
    if (codeFromUrl) window.localStorage.setItem(savedCode, codeFromUrl);
    setCode(codeFromUrl || window.localStorage.getItem(savedCode) || "");
  }, []);
  useEffect(() => {
    if (!db || !ref) { setReferrer(null); return; }
    void inviteStore(db).referrer(ref).then(setReferrer).catch(() => setReferrer(null));
  }, [ref]);
  useEffect(() => {
    if (!db || !user) return;
    void inviteStore(db).myInvite(user.uid).then(setInvite).catch(() => setInvite(null));
    void getDoc(doc(db, "users", user.uid)).then(snapshot => {
      const value = snapshot.data()?.createdAt;
      setCreatedAt(value && typeof value.toDate === "function" ? value.toDate() : null);
    }).catch(() => setCreatedAt(null));
  }, [user]);

  async function redeem(kind: "referral" | "code") {
    if (!db || !user || busy) return;
    setBusy(true); setMessage("");
    const store = inviteStore(db);
    const name = user.displayName || user.email?.split("@")[0] || "";
    try {
      if (kind === "referral" && referrer) {
        if (referrer.uid === user.uid) { setMessage(t("내 초대 링크로는 받을 수 없어요.", "You can't use your own invite link.")); return; }
        await store.redeemReferral(user.uid, name, referrer);
      } else {
        const found = await store.code(code);
        if (!codeOpen(found, kstToday())) { setMessage(t("쓸 수 없는 초대코드예요. 철자나 기간을 확인해 주세요.", "This code can't be used. Check the spelling or its end date.")); return; }
        await store.redeemCode(user.uid, name, found!);
      }
      window.localStorage.removeItem(savedRef);
      window.localStorage.removeItem(savedCode);
      setInvite(await store.myInvite(user.uid));
    } catch {
      setMessage(t("혜택을 받지 못했어요. 가입한 지 14일이 지났거나 이미 초대 혜택을 받은 계정일 수 있어요.", "Couldn't apply it. The account may be older than 14 days or already used an invite."));
    } finally { setBusy(false); }
  }

  const fresh = canRedeem(createdAt ?? null);
  return <main className="page-wrap inner-page support-layout support-public">
    <header className="public-record-heading uau-intro">
      <p>{t("U.A.U 초대", "U.A.U invite")}</p>
      <h1>{referrer ? t(`${referrer.name}님이 U.A.U에 초대했어요.`, `${referrer.name} invited you to U.A.U.`) : t("초대받은 분께 30일 멤버 기능을 열어 드려요.", "Invited? Member tools free for 30 days.")}</h1>
      <p>{t(`멤버 연 69,000원으로 쓰는 기능을 ${inviteRules.trialDays}일 동안 0원에 써 보세요. 카드 등록이 없고, 30일이 지나면 무료 계정으로 돌아갈 뿐 결제되지 않아요.`, `Try the tools members pay ₩69,000 a year for, free for ${inviteRules.trialDays} days. No card, and the account simply goes back to free.`)}</p>
      <ul className="invite-perks">
        <li>{t("작품을 걸어 보는 목업 공간 전부", "Every mockup room for your works")}</li>
        <li>{t("CV 글꼴 5종과 U.A.U 푸터 빼기", "Five CV typefaces, with or without the U.A.U footer")}</li>
        <li>{t("홈 멤버 스포트라이트에 차례로 소개", "A turn in the home Member Spotlight")}</li>
        <li>{t("UNFRAME 스토어 판매 신청", "Ask to sell in the UNFRAME store")}</li>
      </ul>
      <p className="support-metadata">{t("이름 옆 크레스트와 갤러리 피드백은 유료 멤버 전용이에요. 초대 혜택은 가입한 지 14일 안의 계정에서 한 번만 받을 수 있어요.", "The crest beside your name and gallery feedback stay with paid members. An account can take one invite, within 14 days of joining.")}</p>
    </header>
    <section className="support-block">
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p>
        : !user ? <>
          <Link className="button button-blue" href="/login?mode=signup&intent=invite">{t("가입하고 혜택 받기", "Sign up and claim")}</Link>
          <p className="support-metadata">{t("이미 계정이 있다면 로그인해 주세요. 초대 혜택은 가입한 지 14일 안의 계정에만 열려요.", "Already have an account? Sign in. Invites work for accounts up to 14 days old.")}</p>
        </>
        : invite ? <p role="status">{daysLeft(invite) > 0 ? t(`초대 혜택을 쓰고 있어요. 멤버 기능이 ${daysLeft(invite)}일 남았어요.`, `Your invite is active: ${daysLeft(invite)} days of member tools left.`) : t("초대 혜택 기간이 끝났어요.", "Your invite period has ended.")} <Link className="text-link" href="/dashboard/invites">{t("내 초대 보기", "My invites")}</Link></p>
        : createdAt !== undefined && !fresh ? <p>{t("초대 혜택은 가입한 지 14일 안의 계정에서만 받을 수 있어요.", "Invites work only for accounts up to 14 days old.")}</p>
        : <>
          {referrer && <button type="button" className="button button-blue" disabled={busy} onClick={() => void redeem("referral")}>{t(`${referrer.name}님의 초대로 30일 멤버 기능 받기`, `Claim 30 days via ${referrer.name}'s invite`)}</button>}
          <form className="support-form" onSubmit={event => { event.preventDefault(); void redeem("code"); }}>
            <label>{t("초대코드가 있다면", "Have a code?")}<input value={code} maxLength={24} onChange={e => setCode(normalizeCode(e.target.value))} placeholder="UAU-OPEN" /></label>
            <button type="submit" className="button button-quiet" disabled={busy || !code}>{t("초대코드로 받기", "Use code")}</button>
          </form>
        </>}
      {message && <p role="alert">{message}</p>}
    </section>
  </main>;
}
