"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { useAuth } from "../../auth-provider";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { db } from "../../firebase-client";
import { useUserProfile } from "../../profile";
import { DashboardSidebar } from "../dashboard-sidebar";
import { deskProblems, emptyDesk, fairIdFrom, type FairApplication, type FairDesk } from "../../fair-desk/model";
import { fairStore } from "../../fair-desk/store";
import { problemMessages, saveError, statusLabel, type T } from "../../fair-desk/labels";

export function FairHub() {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="fairs" />
    <section className="dashboard-main support-layout">
      <div className="dashboard-top support-top"><div>
        <h1>{t("아트페어", "Art fairs")}</h1>
        <p>{t("페어 운영위원회는 참가 갤러리 모집부터 확정, 출품작 정보 수집, 출품작 페이지 게시까지 한 곳에서 해요. 갤러리는 참가 신청과 부스 정보 입력을 여기서 확인해요.", "Fair committees recruit galleries, confirm booths, collect works and publish the exhibitor page here. Galleries follow their applications and booth details here.")}</p>
      </div></div>
      {loading ? <p>{t("로그인 확인 중…", "Checking sign-in…")}</p> : user
        ? <HubBody key={user.uid} user={user} t={t} />
        : <Link className="button button-blue" href="/login?intent=fairs">{t("로그인하기", "Sign in")}</Link>}
    </section></div></main>;
}

function useIsAdmin(uid: string) {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "admins", uid), snapshot => setIsAdmin(snapshot.exists() && snapshot.data()?.active === true && ["super_admin", "editor", "curator"].includes(String(snapshot.data()?.role))), () => setIsAdmin(false));
  }, [uid]);
  return isAdmin;
}

function HubBody({ user, t }: { user: User; t: T }) {
  const { profile } = useUserProfile(user.uid);
  const isAdmin = useIsAdmin(user.uid);
  const [desks, setDesks] = useState<FairDesk[]>();
  const [apps, setApps] = useState<(FairApplication & { fair?: FairDesk | null })[]>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!db) return;
    const store = fairStore(db);
    setError("");
    try {
      setDesks(await store.myDesks(user.uid, user.emailVerified ? user.email : null));
      const mine = await store.myApplications(user.uid);
      setApps(await Promise.all(mine.map(async app => ({ ...app, fair: await store.desk(app.fairId).catch(() => null) }))));
    } catch (err) { setError(saveError(err, t)); setDesks(current => current ?? []); setApps(current => current ?? []); }
  }, [user, t]);
  useEffect(() => { void load(); }, [load]);
  const canCreate = isAdmin || (profile?.accessStatus === "approved" && ["gallery", "institution", "director", "curator"].includes(profile?.accountType || ""));

  return <>
    {error && <p role="alert">{error}</p>}
    <section className="support-block">
      <h2>{t("내가 운영하는 페어", "Fairs I run")}</h2>
      {desks === undefined ? <p>{t("불러오는 중…", "Loading…")}</p> : desks.length === 0
        ? <p className="support-metadata">{t("아직 운영하는 페어가 없어요.", "You don't run a fair yet.")}</p>
        : desks.map(desk => <article key={desk.id} className="support-record">
          <p className="support-metadata">{[desk.city, desk.startDate && `${desk.startDate}${desk.endDate ? ` – ${desk.endDate}` : ""}`].filter(Boolean).join(" · ") || t("일정 미정", "Dates to be set")}</p>
          <h3>{desk.title.ko || desk.title.en}</h3>
          <p>{desk.applicationsOpen ? t("신청 받는 중", "Accepting applications") : t("신청 닫힘", "Applications closed")} · {desk.exhibitorsPublished ? t("출품작 페이지 공개", "Exhibitor page live") : t("출품작 페이지 비공개", "Exhibitor page not public")}</p>
          <div className="support-actions"><Link className="button button-blue" href={`/dashboard/fairs/${desk.id}`}>{t("운영 화면 열기", "Open the desk")}</Link>{desk.published && <Link className="text-link" href={`/fairs/${desk.id}`}>{t("공개 페이지", "Public page")}</Link>}</div>
        </article>)}
      {canCreate ? <CreateDesk user={user} t={t} onCreated={load} />
        : <p className="support-metadata">{t("페어 공간은 UNFRAME이 승인한 갤러리·기관·디렉터·큐레이터 계정이 만들 수 있어요. 필요하면 문의해 주세요.", "Approved gallery, institution, director and curator accounts can open a fair desk. Contact UNFRAME if you need one.")}</p>}
    </section>
    <section className="support-block">
      <h2>{t("내 참가 신청", "My fair applications")}</h2>
      {apps === undefined ? <p>{t("불러오는 중…", "Loading…")}</p> : apps.length === 0
        ? <p className="support-metadata">{t("아직 신청한 페어가 없어요. 운영위원회가 보낸 페어 주소에서 신청할 수 있어요.", "No applications yet. Apply from the link the fair committee sends you.")}</p>
        : apps.map(app => <article key={app.fairId} className="support-record">
          <p className="support-metadata"><span className={`fair-status${app.status === "declined" || app.status === "withdrawn" ? " is-warn" : ""}`}>{statusLabel(app.status, t)}</span>{app.boothNumber && ` · ${t("부스", "Booth")} ${app.boothNumber}`}</p>
          <h3>{app.fair ? app.fair.title.ko || app.fair.title.en : app.fairId}</h3>
          {app.status === "confirmed" && app.exhibitStatus !== "submitted" && <p>{app.exhibitStatus === "revision" ? t("운영위원회가 출품 정보 수정을 요청했어요.", "The committee asked for changes to your works.") : t("출품 작가와 작품 정보를 입력해 주세요.", "Add your artists and works.")}</p>}
          <Link className="button button-blue" href={`/fairs/${app.fairId}/booth`}>{app.status === "confirmed" ? t("부스 정보 입력", "Fill in my booth") : t("신청 내용 보기", "View application")}</Link>
        </article>)}
    </section>
  </>;
}

function CreateDesk({ user, t, onCreated }: { user: User; t: T; onCreated: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [ko, setKo] = useState(""), [en, setEn] = useState(""), [id, setId] = useState(""), [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string[]>([]);
  if (!open) return <button type="button" className="button button-quiet" onClick={() => setOpen(true)}>{t("새 페어 공간 만들기", "Open a new fair desk")}</button>;
  const address = touched ? id : fairIdFrom(en);
  return <form className="fair-card" onSubmit={async event => {
    event.preventDefault();
    if (!db || busy) return;
    const desk: FairDesk = { ...emptyDesk(address, user.uid), title: { ko: ko.trim(), en: en.trim() }, contactEmail: user.email || "" };
    const problems = deskProblems(desk);
    if (problems.length) { setError(problemMessages(problems, t)); return; }
    setBusy(true); setError([]);
    try {
      const store = fairStore(db);
      await store.createDesk(desk);
      window.location.href = `/dashboard/fairs/${address}`;
      await onCreated();
    } catch (err) {
      setError([(err as { code?: string })?.code === "permission-denied" ? t("만들지 못했어요. 이미 쓰고 있는 페어 주소일 수 있어요. 다른 주소로 다시 해 보세요.", "Couldn't create it. The address may be taken; try another.") : saveError(err, t)]);
      setBusy(false);
    }
  }}>
    <label>{t("페어 이름 (국문)", "Fair name (Korean)")}<input value={ko} onChange={e => setKo(e.target.value)} maxLength={80} required /></label>
    <label>{t("페어 이름 (영문)", "Fair name (English)")}<input value={en} onChange={e => setEn(e.target.value)} maxLength={80} required /></label>
    <label>{t("페어 주소", "Fair address")}<input value={address} onChange={e => { setTouched(true); setId(e.target.value.toLowerCase()); }} maxLength={40} pattern="[a-z0-9][a-z0-9-]{1,38}[a-z0-9]" required />
      <span className="support-metadata">uau.unframe.kr/fairs/{address || "…"} · {t("만든 뒤에는 바꿀 수 없어요.", "Can't be changed later.")}</span></label>
    {error.map(message => <p key={message} role="alert">{message}</p>)}
    <div className="support-actions"><button className="button button-blue" type="submit" disabled={busy}>{busy ? t("만드는 중…", "Creating…") : t("페어 공간 만들기", "Create fair desk")}</button><button type="button" className="button button-quiet" onClick={() => setOpen(false)}>{t("취소", "Cancel")}</button></div>
  </form>;
}
