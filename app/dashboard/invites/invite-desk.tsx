"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { db } from "../../firebase-client";
import { useUserProfile } from "../../profile";
import { DashboardSidebar } from "../dashboard-sidebar";
import { daysLeft, inviteRules, type Invite } from "../../invites/model";
import { inviteStore } from "../../invites/store";

type T = (ko: string, en: string) => string;

export function InviteDesk() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="invites" />
    <section className="dashboard-main support-layout">
      <div className="dashboard-top support-top"><div>
        <h1>{t("초대", "Invites")}</h1>
        <p>{t(`내 초대 링크로 가입한 사람은 ${inviteRules.trialDays}일 동안 멤버 도구를 무료로 써요. 그분이 작가 페이지를 공개하고 작품을 ${inviteRules.requiredWorks}점 이상 올리면 나에게 ${inviteRules.referralOrbs}오브가 들어와요. ${inviteRules.referralCap}명까지 받을 수 있어요.`, `People who join with your link get ${inviteRules.trialDays} days of member tools. When they publish a page with ${inviteRules.requiredWorks}+ works, you get ${inviteRules.referralOrbs} Orbs, for up to ${inviteRules.referralCap} people.`)}</p>
      </div></div>
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user ? <InviteBody key={user.uid} user={user} t={t} /> : <Link className="button button-blue" href="/login">{t("로그인하기", "Sign in")}</Link>}
    </section></div></main>;
}

function InviteBody({ user, t }: { user: User; t: T }) {
  const { profile } = useUserProfile(user.uid);
  const [mine, setMine] = useState<Invite | null>();
  const [invitees, setInvitees] = useState<Invite[]>();
  const [count, setCount] = useState(0);
  const [copied, setCopied] = useState(false), [busy, setBusy] = useState(""), [message, setMessage] = useState("");
  const load = useCallback(async () => {
    if (!db) return;
    const store = inviteStore(db);
    setMine(await store.myInvite(user.uid).catch(() => null));
    setCount(await store.rewardCount(user.uid).catch(() => 0));
    const list = await store.myInvitees(user.uid).catch(() => []);
    // Whether an invited artist is ready is checked by the rules when the Orbs are collected,
    // because their page address lives in their private account record.
    setInvitees(list);
  }, [user.uid]);
  useEffect(() => { void load(); }, [load]);

  const slug = profile?.publicSlug;
  const link = typeof window !== "undefined" && slug ? `${window.location.origin}/invite?ref=${encodeURIComponent(slug)}` : "";
  return <>
    {mine && <section className="support-block"><h2>{t("내가 받은 초대", "My invite")}</h2>
      <p>{daysLeft(mine) > 0 ? t(`멤버 도구가 ${daysLeft(mine)}일 남았어요. 끝나면 자동으로 무료 계정으로 돌아가고, 결제는 되지 않아요.`, `${daysLeft(mine)} days of member tools left. Afterwards the account returns to free; nothing is charged.`) : t("초대 혜택 기간이 끝났어요.", "Your invite period has ended.")}</p>
      <Link className="text-link" href="/membership">{t("멤버십 보기", "See membership")}</Link></section>}
    <section className="support-block">
      <h2>{t("내 초대 링크", "My invite link")}</h2>
      {link ? <>
        <p className="support-answer">{link}</p>
        <button type="button" className="button button-blue" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }}>{copied ? t("복사했어요", "Copied") : t("초대 링크 복사", "Copy invite link")}</button>
      </> : <p className="support-metadata">{t("작가 페이지 주소가 생기면 초대 링크가 만들어져요. 다른 회원이 이 링크로 가입하려면 내 작가 페이지가 공개돼 있어야 해요.", "Your link appears once you have a public page address. Your page must be public for the link to work.")}</p>}
      <p className="support-metadata">{t(`받은 오브 ${count * inviteRules.referralOrbs}개 · ${count}/${inviteRules.referralCap}명`, `${count * inviteRules.referralOrbs} Orbs earned · ${count}/${inviteRules.referralCap} people`)}</p>
    </section>
    <section className="support-block">
      <h2>{t(`내 초대로 가입한 사람 ${invitees?.length ?? 0}명`, `${invitees?.length ?? 0} people joined with your link`)}</h2>
      {invitees?.length === 0 && <p className="support-metadata">{t("아직 없어요.", "No one yet.")}</p>}
      {invitees?.map(item => <article key={item.inviteeUid} className="support-record">
        <h3>{item.inviteeName || t("이름 없음", "No name")}</h3>
        <p className="support-metadata">{item.rewarded ? t(`${inviteRules.referralOrbs}오브 받음`, `${inviteRules.referralOrbs} Orbs collected`) : t(`작가 페이지 공개와 작품 ${inviteRules.requiredWorks}점이 되면 오브를 받을 수 있어요.`, `Orbs open once they publish a page with ${inviteRules.requiredWorks} works.`)}</p>
        {!item.rewarded && count < inviteRules.referralCap && <button type="button" className="button button-quiet" disabled={busy === item.inviteeUid} onClick={async () => {
          if (!db) return;
          setBusy(item.inviteeUid); setMessage("");
          try { await inviteStore(db).claimReward(user.uid, item); setMessage(t(`${inviteRules.referralOrbs}오브를 받았어요.`, `${inviteRules.referralOrbs} Orbs added.`)); await load(); }
          catch { setMessage(t("아직 받을 수 없어요. 초대한 분이 작가 페이지를 공개하고 작품을 3점 이상 올렸는지 확인해 주세요.", "Not yet. Check that they published their page with at least 3 works.")); }
          finally { setBusy(""); }
        }}>{t(`${inviteRules.referralOrbs}오브 받기`, `Collect ${inviteRules.referralOrbs} Orbs`)}</button>}
      </article>)}
      {message && <p role="status">{message}</p>}
    </section>
  </>;
}
