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
import { daysLeft, inviteRules, type Invite, type ReferralResult } from "../../invites/model";
import { inviteStore } from "../../invites/store";
import { claimReferral } from "../../invites/client";

type T = (ko: string, en: string) => string;

export function InviteDesk() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="invites" />
    <section className="dashboard-main support-layout">
      <div className="dashboard-top support-top"><div>
        <h1>{t("친구 초대", "Invite friends")}</h1>
        <p>{t(`내 초대 링크로 가입한 작가는 ${inviteRules.trialDays}일 동안 멤버 기능을 무료로 써요. 그 작가가 작가 페이지를 공개하고 작품을 ${inviteRules.requiredWorks}점 이상 올리면 나에게 ${inviteRules.referralOrbs}오브가 자동으로 들어와요. ${inviteRules.referralCap}명까지, 최대 ${inviteRules.referralCap * inviteRules.referralOrbs}오브예요.`, `Artists who join with your link get ${inviteRules.trialDays} days of member tools. When they publish a page with ${inviteRules.requiredWorks}+ works, ${inviteRules.referralOrbs} Orbs arrive on their own, for up to ${inviteRules.referralCap} people.`)}</p>
      </div></div>
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user ? <InviteBody key={user.uid} user={user} t={t} /> : <Link className="button button-blue" href="/login">{t("로그인하기", "Sign in")}</Link>}
    </section></div></main>;
}

const status = (t: T, item: Invite, result?: ReferralResult) =>
  item.rewarded || result === "paid" || result === "already" ? t(`${inviteRules.referralOrbs}오브 받음`, `${inviteRules.referralOrbs} Orbs received`)
  : result === "cap" ? t(`보상은 ${inviteRules.referralCap}명까지예요.`, `Rewards stop at ${inviteRules.referralCap} people.`)
  : result === "waiting" ? t("조건은 채웠어요. 오브는 곧 자동으로 들어와요. 이 화면을 다시 열면 한 번 더 확인해요.", "Done on their side. The Orbs follow shortly; opening this page checks again.")
  : t(`작가 페이지 공개와 작품 ${inviteRules.requiredWorks}점이 되면 오브가 자동으로 들어와요.`, `Orbs arrive once they publish a page with ${inviteRules.requiredWorks} works.`);

function InviteBody({ user, t }: { user: User; t: T }) {
  const { profile } = useUserProfile(user.uid);
  const [mine, setMine] = useState<Invite | null>();
  const [invitees, setInvitees] = useState<Invite[]>();
  const [results, setResults] = useState<Record<string, ReferralResult>>({});
  const [count, setCount] = useState(0);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!db) return;
    const store = inviteStore(db);
    const own = await store.myInvite(user.uid).catch(() => null);
    const list = await store.myInvitees(user.uid).catch(() => []);
    setMine(own); setInvitees(list);
    setCount(await store.rewardCount(user.uid).catch(() => 0));
    // Opening this page is enough: each friend who is ready is paid here, one by one.
    const open = [...list.filter(item => !item.rewarded), ...(own && own.via === "referral" && !own.rewarded ? [own] : [])];
    for (const item of open) {
      const result = await claimReferral(user, item.inviteeUid);
      setResults(current => ({ ...current, [item.inviteeUid]: result }));
      if (result === "paid") setCount(await store.rewardCount(user.uid).catch(() => 0));
    }
  }, [user]);
  useEffect(() => { void load(); }, [load]);

  const slug = profile?.publicSlug;
  const link = typeof window !== "undefined" && slug ? `${window.location.origin}/invite?ref=${encodeURIComponent(slug)}` : "";
  return <>
    {mine && <section className="support-block"><h2>{t("내가 받은 초대", "My invite")}</h2>
      <p>{daysLeft(mine) > 0 ? t(`멤버 기능이 ${daysLeft(mine)}일 남았어요. 끝나면 자동으로 무료 계정으로 돌아가고, 결제는 되지 않아요.`, `${daysLeft(mine)} days of member tools left. Afterwards the account returns to free; nothing is charged.`) : t("초대 혜택 기간이 끝났어요.", "Your invite period has ended.")}</p>
      {mine.via === "referral" && !mine.rewarded && <p className="support-metadata">{t(`작가 페이지를 공개하고 작품을 ${inviteRules.requiredWorks}점 이상 올리면 초대해 준 작가에게 ${inviteRules.referralOrbs}오브가 가요.`, `When your page is public with ${inviteRules.requiredWorks}+ works, the artist who invited you gets ${inviteRules.referralOrbs} Orbs.`)}</p>}
      <Link className="text-link" href="/membership">{t("멤버십 보기", "See membership")}</Link></section>}
    <section className="support-block">
      <h2>{t("내 초대 링크", "My invite link")}</h2>
      {link ? <>
        <p className="support-answer">{link}</p>
        <button type="button" className="button button-blue" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }}>{copied ? t("복사했어요", "Copied") : t("초대 링크 복사", "Copy invite link")}</button>
      </> : <p className="support-metadata">{t("작가 페이지 주소가 생기고 페이지를 공개하면 초대 링크가 만들어져요.", "Your link appears once your page has an address and is public.")}</p>}
      <p className="support-metadata">{t(`받은 오브 ${count * inviteRules.referralOrbs}개 · ${count}/${inviteRules.referralCap}명`, `${count * inviteRules.referralOrbs} Orbs earned · ${count}/${inviteRules.referralCap} people`)}</p>
    </section>
    <section className="support-block">
      <h2>{t(`내 초대로 가입한 작가 ${invitees?.length ?? 0}명`, `${invitees?.length ?? 0} artists joined with your link`)}</h2>
      {invitees?.length === 0 && <p className="support-metadata">{t("아직 없어요.", "No one yet.")}</p>}
      {invitees?.map(item => <article key={item.inviteeUid} className="support-record">
        <h3>{item.inviteeName || t("이름 없음", "No name")}</h3>
        <p className="support-metadata">{status(t, item, results[item.inviteeUid])}</p>
      </article>)}
    </section>
  </>;
}
