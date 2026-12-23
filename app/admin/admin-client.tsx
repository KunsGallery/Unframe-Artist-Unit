"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { ArrowUpRight, Bell, Check, FileText, LayoutDashboard, LogOut, Mail, ShieldCheck, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { MetaLine } from "../components";
import { useAuth } from "../auth-provider";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { createNotification, type UauNotification } from "../notifications";
import MailTestPanel from "./mail-test-panel";
import { decideRoleChange, roleNameKo } from "./role-change";
import WorkSalePanel from "./work-sale-panel";

type AdminRole = "super_admin" | "editor" | "curator" | "support" | "finance" | "moderator";
type AdminRecord = { id: string; role?: AdminRole; active?: boolean; email?: string };
type DataRecord = { id: string; [key: string]: unknown };
const roles: AdminRole[] = ["super_admin", "editor", "curator", "support", "finance", "moderator"];

function useAdminData(uid?: string | null) {
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [role, setRole] = useState<AdminRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<Record<string, DataRecord[]>>({});
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  useEffect(() => {
    if (!uid || !db) {
      setAccess("denied");
      return;
    }

    const firestore = db;
    const unsubscribeAccess = onSnapshot(doc(firestore, "admins", uid), (snapshot) => {
      const data = snapshot.data();
      const nextRole = snapshot.exists() && data?.active === true && roles.includes(data.role as AdminRole) ? data.role as AdminRole : null;
      setRole(nextRole);
      setAccess(nextRole ? "allowed" : "denied");
    }, () => {
      setError("Admin access could not be verified.");
      setAccess("denied");
    });
    return unsubscribeAccess;
  }, [uid]);

  useEffect(() => {
    if (!uid || !db || access !== "allowed") return;
    const firestore = db;
    const names = ["users", "artists", "public_profiles", "exhibitions", "notifications", "engagement_events", "work_inquiries"];
    const unsubscribeCollections = names.map((name) => onSnapshot(collection(firestore, name), (snapshot) => {
      setCollections((current) => ({ ...current, [name]: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) }));
    }, (snapshotError) => setError(snapshotError.message)));
    const unsubscribeAdmins = onSnapshot(collection(firestore, "admins"), (snapshot) => {
      setAdmins(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AdminRecord)));
    }, (snapshotError) => setError(snapshotError.message));

    return () => {
      unsubscribeCollections.forEach((unsubscribe) => unsubscribe());
      unsubscribeAdmins();
    };
  }, [access, uid]);

  return { access, role, error, collections, admins };
}

export default function AdminClient() {
  const { locale } = useLanguage();
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();
  const { access, role, error, collections, admins } = useAdminData(user?.uid);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notificationForm, setNotificationForm] = useState({ recipientUid: "", title: "", body: "", type: "System update" });
  const [adminForm, setAdminForm] = useState({ uid: "", role: "editor" as AdminRole });
  const [recipientSearch, setRecipientSearch] = useState("");
  const [adminSearch, setAdminSearch] = useState("");
  const matches = (term: string) => (collections.users || []).filter((item) => `${item.displayName || ""} ${item.email || ""}`.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, router, user]);

  const stats = useMemo(() => ({
    users: collections.users?.length ?? 0,
    artists: collections.artists?.length ?? 0,
    artworks: (collections.public_profiles ?? []).filter((profile) => profile.published === true && profile.isDemonstration !== true && profile.accountType === "artist").reduce((count, profile) => count + (Array.isArray(profile.siteWorks) ? profile.siteWorks.filter((work) => work && typeof work === "object" && Boolean(work.title) && Boolean(work.imageUrl)).length : 0), 0),
    projects: collections.exhibitions?.filter((item) => item.published === true).length ?? 0,
    notifications: collections.notifications?.length ?? 0,
    views: (collections.engagement_events ?? []).filter((event) => event.action === "view").length,
    saves: (collections.engagement_events ?? []).filter((event) => event.action === "save" && event.active !== false).length,
  }), [collections]);
  const pendingArtists = useMemo(() => (collections.artists ?? []).filter((artist) => artist.applicationStatus === "pending"), [collections.artists]);
  const pendingRoleRequests = useMemo(() => (collections.users ?? []).filter((item) => (item.accessStatus === "pending" && item.accountType !== "artist") || Boolean(item.requestedAccountType)), [collections.users]);
  const recentNotifications = useMemo(() => (collections.notifications ?? []).slice(0, 6) as UauNotification[], [collections.notifications]);
  const canReview = role === "super_admin" || role === "moderator" || role === "support";

  async function approveArtist(artistId: string) {
    if (!db || !canReview) return;
    const firestore = db;
    setActionError(null);
    try {
      await runTransaction(firestore, async (transaction) => {
        const artistRef = doc(firestore, "artists", artistId);
        const counterRef = doc(firestore, "counters", "foundingArtists");
        const artistSnapshot = await transaction.get(artistRef);
        if (!artistSnapshot.exists()) throw new Error("Artist application no longer exists.");
        const artist = artistSnapshot.data();
        const ownerUid = typeof artist.ownerUid === "string" ? artist.ownerUid : "";
        const userRef = ownerUid ? doc(firestore, "users", ownerUid) : null;
        const userSnapshot = userRef ? await transaction.get(userRef) : null;
        const counterSnapshot = await transaction.get(counterRef);
        const existingNumber = typeof artist.foundingNumber === "number" ? artist.foundingNumber : null;
        const nextNumber = existingNumber ?? Number(counterSnapshot.data()?.nextNumber ?? 1);
        const foundingStatus = nextNumber <= 100 ? "founding" : "regular";
        const artistIdLabel = `U.A.U. ${String(nextNumber).padStart(3, "0")}`;
        if (!existingNumber) transaction.set(counterRef, { nextNumber: nextNumber + 1, updatedAt: serverTimestamp() }, { merge: true });
        transaction.update(artistRef, {
          verified: true,
          applicationStatus: "approved",
          published: true,
          uauArtistId: artistIdLabel,
          foundingNumber: nextNumber,
          foundingStatus,
          verificationStatus: "approved",
          verifiedAt: serverTimestamp(),
          approvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (userRef) {
          const userData = userSnapshot?.data();
          const publicSlug = typeof userData?.publicSlug === "string" ? userData.publicSlug : "";
          transaction.set(userRef, {
            // Keep the editor's publish switch in step with the page approval publishes,
            // or the artist's next save would take the page private again.
            ...(publicSlug ? { sitePublished: true } : {}),
            uauArtistId: artistIdLabel,
            foundingNumber: nextNumber,
            foundingStatus,
            verificationStatus: "approved",
            verifiedAt: serverTimestamp(),
            approvedAt: serverTimestamp(),
            connectedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }, { merge: true });
          if (publicSlug) transaction.set(doc(firestore, "public_profiles", publicSlug), {
            uauArtistId: artistIdLabel,
            foundingNumber: nextNumber,
            foundingStatus,
            verificationStatus: "approved",
            verifiedAt: serverTimestamp(),
            published: true,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        }
      });
      setNotice(tx(locale, "Artist approved, numbered, and published.", "아티스트를 승인하고 번호를 발급해 공개했습니다."));
    } catch (approveError) {
      setActionError(approveError instanceof Error ? approveError.message : "Approval failed.");
    }
  }

  async function reviewRole(item: DataRecord, next: "approved" | "rejected") {
    if (!db || !canReview) return;
    setActionError(null);
    const uid = String(item.id);
    try {
      if (item.requestedAccountType) {
        await decideRoleChange({ uid, requestedAccountType: item.requestedAccountType, publicSlug: item.publicSlug }, next === "approved");
        setNotice(next === "approved" ? tx(locale, "Role changed.", "역할을 바꿨습니다.") : tx(locale, "Role change declined.", "역할 변경 요청을 돌려보냈습니다."));
        return;
      }
      await updateDoc(doc(db, "users", uid), { accessStatus: next, approvedAt: next === "approved" ? serverTimestamp() : null });
      await createNotification({ recipientUid: uid, title: next === "approved" ? "Your U.A.U room is open" : "Your U.A.U access needs a little more context", body: next === "approved" ? "Your role access has been approved. The next room is ready." : "We could not open this role yet. You can keep exploring and update your profile.", href: "/dashboard", type: "Role access" }).catch(() => undefined);
      setNotice(tx(locale, next === "approved" ? "Role access approved." : "Role request put on hold.", next === "approved" ? "역할 승인이 완료되었습니다." : "역할 신청을 보류했습니다."));
    } catch (reviewError) {
      setActionError(reviewError instanceof Error ? reviewError.message : "Role access could not be updated.");
    }
  }

  async function sendNotification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!notificationForm.recipientUid || !notificationForm.title || !notificationForm.body) return;
    setSending(true);
    setActionError(null);
    try {
      await createNotification(notificationForm);
      setNotificationForm({ recipientUid: "", title: "", body: "", type: "System update" });
      setNotice(tx(locale, "Notification sent in real time.", "알림을 실시간으로 발송했습니다."));
    } catch (sendError) {
      setActionError(sendError instanceof Error ? sendError.message : "Notification could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || !adminForm.uid.trim() || role !== "super_admin") return;
    setActionError(null);
    try {
      await setDoc(doc(db, "admins", adminForm.uid.trim()), { role: adminForm.role, active: true, updatedAt: serverTimestamp() }, { merge: true });
      setAdminForm({ uid: "", role: "editor" });
      setNotice(tx(locale, "Admin access updated.", "관리자 권한을 업데이트했습니다."));
    } catch (adminError) {
      setActionError(adminError instanceof Error ? adminError.message : "Admin access could not be updated.");
    }
  }

  async function revokeAdmin(adminUid: string) {
    if (!db || role !== "super_admin") return;
    try {
      await updateDoc(doc(db, "admins", adminUid), { active: false, updatedAt: serverTimestamp() });
      setNotice(tx(locale, "Admin access revoked.", "관리자 권한을 해제했습니다."));
    } catch (revokeError) {
      setActionError(revokeError instanceof Error ? revokeError.message : "Admin access could not be revoked.");
    }
  }

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  if (authLoading || !user || access === "checking") {
    return <main className="admin-page"><div className="auth-guard">{tx(locale, "Checking administrator access…", "관리자 권한을 확인하고 있습니다…")}</div></main>;
  }

  if (access === "denied") {
    return <main className="admin-page"><div className="admin-denied"><ShieldCheck size={28} /><h1>{tx(locale, "This room is private.", "이 공간은 관리자 전용입니다.")}</h1><p>{tx(locale, "Your account does not have an active u.a.u admin role.", "현재 계정에는 활성화된 u.a.u 관리자 권한이 없습니다.")}</p><button className="button button-blue" type="button" onClick={() => router.replace("/dashboard")}>{tx(locale, "Return to dashboard", "대시보드로 돌아가기")} <ArrowUpRight size={15} /></button></div></main>;
  }

  return <main className="admin-page"><div className="admin-wrap"><aside className="admin-nav"><span className="dash-label">{tx(locale, "Admin / UNFRAME", "관리자 / UNFRAME")}</span><a className="active" href="#overview"><LayoutDashboard size={16} /> {tx(locale, "Overview", "개요")}</a><a href="#access-requests"><Users size={16} /> {tx(locale, "Approval requests", "승인 신청")} {pendingRoleRequests.length > 0 && <b>{pendingRoleRequests.length}</b>}</a><a href="#review"><Users size={16} /> {tx(locale, "Artist review", "아티스트 검토")} {pendingArtists.length > 0 && <b>{pendingArtists.length}</b>}</a><a href="#notifications"><Bell size={16} /> {tx(locale, "Notifications", "알림")}</a><a href="#work-sales"><Check size={16} /> {tx(locale, "Work sales", "작품 판매")}</a><a href="#mail-test"><Mail size={16} /> {tx(locale, "Test mail", "테스트 메일")}</a><a href="#content"><FileText size={16} /> {tx(locale, "Content", "콘텐츠")}</a><a href="/admin/organizations"><FileText size={16} /> {tx(locale, "Galleries & exhibitions", "갤러리·전시")}</a>{(role === "super_admin" || role === "editor" || role === "curator") && <a href="/admin/artist-support"><FileText size={16} /> {tx(locale, "Artist feedback & Open Table", "작가 피드백 · 오픈테이블")}</a>}<a href="/admin/activity"><Users size={16} /> {tx(locale, "Activity & editor picks", "활동 점수·에디터 픽")}</a>{(role === "super_admin" || role === "editor" || role === "curator") && <a href="/admin/season"><Users size={16} /> {tx(locale, "Opening season & invite codes", "오프닝 시즌·초대코드")}</a>}{role === "super_admin" && <a href="/admin/imweb"><FileText size={16} /> {tx(locale, "Imweb store", "아임웹 스토어 연결")}</a>}{role === "super_admin" && <a href="#admins"><ShieldCheck size={16} /> {tx(locale, "Admin access", "관리자 권한")}</a>}<div className="dash-bottom"><span>{user.displayName || user.email || "u.a.u admin"}</span><small>{tx(locale, "Active administrator", "활성 관리자")}</small><button className="dashboard-signout" type="button" onClick={handleLogout}><LogOut size={14} /> {tx(locale, "Sign out", "로그아웃")}</button></div></aside><section className="admin-main"><div id="overview" className="admin-top"><div><MetaLine>{tx(locale, "ADMIN / SYSTEM OVERVIEW", "관리자 / 시스템 개요")}</MetaLine><h1>{tx(locale, <>The unit,<br /><em>in motion.</em></>, <>움직이는<br /><em>유닛.</em></>)}</h1></div><span className="admin-date">{tx(locale, "Live Firestore view", "Firestore 실시간 보기")}</span></div>{(notice || actionError || error) && <div className={actionError || error ? "admin-alert is-error" : "admin-alert"}>{actionError || error || notice}<button type="button" onClick={() => { setNotice(null); setActionError(null); }} aria-label={tx(locale, "Dismiss message", "메시지 닫기")}><X size={14} /></button></div>}<section id="access-requests" className="admin-access-requests"><div className="admin-section-head"><div><MetaLine>{tx(locale, "ROLE ACCESS", "역할 권한")}</MetaLine><h2>{tx(locale, "Approval requests", "승인 신청")}</h2></div><span className="admin-request-count">{pendingRoleRequests.length} {tx(locale, "waiting", "건 대기 중")}</span></div>{pendingRoleRequests.length === 0 && <p className="admin-empty">{tx(locale, "No role requests are waiting.", "대기 중인 역할 신청이 없습니다.")}</p>}{pendingRoleRequests.slice(0, 8).map((item) => <div className="role-review-row" key={item.id}><div><MetaLine>{item.requestedAccountType ? `역할 변경: ${roleNameKo(item.accountType)} → ${roleNameKo(item.requestedAccountType)}` : String(item.accountType || "role")} · {String(item.basedInCity || "—")}</MetaLine><h2>{String(item.displayName || item.email || item.id)}</h2><small>{String(item.email || "")} · {item.id}</small>{typeof item.roleRequestNote === "string" && item.roleRequestNote && <p className="role-review-note">“{item.roleRequestNote}”</p>}</div><div className="review-actions"><button type="button" className="button button-blue" onClick={() => void reviewRole(item, "approved")}><Check size={14} /> {tx(locale, "Approve", "승인")}</button><button type="button" className="button button-quiet" onClick={() => void reviewRole(item, "rejected")}><X size={14} /> {tx(locale, "Hold", "보류")}</button></div></div>)}</section><div className="admin-stats"><div><span>{tx(locale, "Registered users", "가입 사용자")}</span><strong>{stats.users}</strong><small>{tx(locale, "Live collection", "실시간 컬렉션")}</small></div><div><span>{tx(locale, "Artists", "아티스트")}</span><strong>{stats.artists}</strong><small>{tx(locale, String(pendingArtists.length) + " pending review", "검토 대기 " + pendingArtists.length + "명")}</small></div><div><span>{tx(locale, "Works", "작품")}</span><strong>{stats.artworks}</strong><small>{tx(locale, "Live collection", "실시간 컬렉션")}</small></div><div><span>{tx(locale, "Projects", "프로젝트")}</span><strong>{stats.projects}</strong><small>{tx(locale, "Live collection", "실시간 컬렉션")}</small></div></div><div id="review" className="admin-columns"><section className="admin-table"><div className="admin-section-head"><div><MetaLine>{tx(locale, "REVIEW QUEUE", "검토 대기열")}</MetaLine><h2>{tx(locale, "Artist applications", "아티스트 신청")}</h2></div></div>{pendingArtists.length === 0 && <p className="admin-empty">{tx(locale, "No artist applications are waiting.", "대기 중인 아티스트 신청이 없습니다.")}</p>}{pendingArtists.slice(0, 8).map((artist) => <div className="review-row" key={artist.id}><span>{artist.id.slice(0, 6)}</span><div><strong>{String(artist.name ?? artist.artistName ?? "Unnamed artist")}</strong><small>{String(artist.basedInCity ?? artist.nationality ?? "—")}</small></div><button type="button" onClick={() => approveArtist(artist.id)} aria-label={tx(locale, "Approve artist", "아티스트 승인")}><Check size={15} /></button></div>)}</section><section id="content" className="admin-activity"><div className="admin-section-head"><div><MetaLine>{tx(locale, "SYSTEM PULSE", "시스템 현황")}</MetaLine><h2>{tx(locale, "What is connected", "연결된 시스템")}</h2></div></div>{[[tx(locale, "Notifications", "알림"), stats.notifications], [tx(locale, "Administrators", "관리자"), admins.filter((admin) => admin.active).length], [tx(locale, "Users", "사용자"), stats.users]].map(([label, count]) => <div className="log-row" key={String(label)}><i /><p>{String(label)}<strong>{String(count)}</strong><small>{tx(locale, "Documents in Firestore", "Firestore 문서")}</small></p></div>)}</section></div><section id="notifications" className="admin-tool-grid"><div className="admin-tool"><MetaLine>{tx(locale, "REAL-TIME DELIVERY", "실시간 발송")}</MetaLine><h2>{tx(locale, "Send a note into the unit.", "유닛에 알림 보내기.")}</h2><form onSubmit={sendNotification}><label>{tx(locale, "Find recipient", "수신자 검색")}<input value={recipientSearch} onChange={(event) => setRecipientSearch(event.target.value)} placeholder={tx(locale, "Name or email", "이름 또는 이메일")}/></label><label>{tx(locale, "Recipient", "수신자 선택")}<select required value={notificationForm.recipientUid} onChange={(event) => setNotificationForm({ ...notificationForm, recipientUid: event.target.value })}><option value="">{tx(locale, "Select a member", "회원을 선택하세요")}</option>{matches(recipientSearch).map((item) => <option value={item.id} key={item.id}>{String(item.displayName || item.email || item.id)} · {String(item.email || "")}</option>)}</select></label><label>{tx(locale, "Title", "제목")}<input value={notificationForm.title} onChange={(event) => setNotificationForm({ ...notificationForm, title: event.target.value })} placeholder={tx(locale, "A new thread is waiting", "새로운 실마리가 도착했습니다")} required /></label><label>{tx(locale, "Message", "메시지")}<textarea value={notificationForm.body} onChange={(event) => setNotificationForm({ ...notificationForm, body: event.target.value })} placeholder={tx(locale, "Write a short update…", "짧은 업데이트를 작성해주세요…")} rows={3} required /></label><label>{tx(locale, "Type", "유형")}<input value={notificationForm.type} onChange={(event) => setNotificationForm({ ...notificationForm, type: event.target.value })} /></label><button className="button button-blue" type="submit" disabled={sending}>{sending ? tx(locale, "Sending…", "발송 중…") : tx(locale, "Send notification", "알림 보내기")} <ArrowUpRight size={15} /></button></form></div><div className="admin-tool"><MetaLine>{tx(locale, "RECENT NOTIFICATIONS", "최근 알림")}</MetaLine><h2>{tx(locale, "The live feed.", "실시간 피드.")}</h2>{recentNotifications.length === 0 && <p className="admin-empty">{tx(locale, "No notifications have been sent yet.", "아직 발송된 알림이 없습니다.")}</p>}{recentNotifications.map((notification) => <div className="admin-notification-row" key={notification.id}><span className={notification.read ? "read-state" : "unread-state"}>{notification.read ? "read" : "new"}</span><div><strong>{notification.title}</strong><small>{notification.recipientUid}</small></div></div>)}</div></section><WorkSalePanel users={collections.users ?? []} profiles={collections.public_profiles ?? []} canReview={canReview} adminUid={user.uid} locale={locale} /><MailTestPanel user={user} />{role === "super_admin" && <section id="admins" className="admin-tool-grid"><div className="admin-tool"><MetaLine>{tx(locale, "ACCESS CONTROL", "접근 제어")}</MetaLine><h2>{tx(locale, "Give the right people a key.", "필요한 사람에게 키를 주세요.")}</h2><form onSubmit={addAdmin}><label>{tx(locale, "Find member", "회원 검색")}<input value={adminSearch} onChange={(event) => setAdminSearch(event.target.value)} placeholder={tx(locale, "Name or email", "이름 또는 이메일")}/></label><label>{tx(locale, "Member", "회원 선택")}<select required value={adminForm.uid} onChange={(event) => setAdminForm({ ...adminForm, uid: event.target.value })}><option value="">{tx(locale, "Select a member", "회원을 선택하세요")}</option>{matches(adminSearch).map((item) => <option value={item.id} key={item.id}>{String(item.displayName || item.email || item.id)} · {String(item.email || "")}</option>)}</select></label><label>{tx(locale, "Role", "역할")}<select value={adminForm.role} onChange={(event) => setAdminForm({ ...adminForm, role: event.target.value as AdminRole })}>{roles.map((role) => <option value={role} key={role}>{role}</option>)}</select></label><button className="button button-blue" type="submit">{tx(locale, "Grant access", "권한 부여")} <ArrowUpRight size={15} /></button></form></div><div className="admin-tool"><MetaLine>{tx(locale, "ADMIN REGISTRY", "관리자 목록")}</MetaLine><h2>{tx(locale, "Who can enter.", "접근 가능한 사람.")}</h2>{admins.map((admin) => <div className="admin-notification-row" key={admin.id}><span className={admin.active ? "read-state" : "revoked-state"}>{admin.active ? "active" : "revoked"}</span><div><strong>{admin.email || admin.id}</strong><small>{admin.role || "editor"}</small></div>{admin.id !== user.uid && admin.active && <button type="button" onClick={() => revokeAdmin(admin.id)} aria-label={tx(locale, "Revoke access", "권한 해제")}><X size={14} /></button>}</div>)}</div></section>}</section></div></main>;
}
