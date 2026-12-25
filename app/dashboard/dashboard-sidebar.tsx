"use client";

import { useUserProfile } from "../profile";
import Link from "next/link";
import { ArrowUpRight, ListChecks, Bell, BookOpen, Bookmark, Boxes, FolderKanban, Store, LogOut, Mail, Plus, ShieldCheck, UserRound, FileText, Image as ImageIcon, WandSparkles, Sparkles, Eye, Film, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useLanguage } from "../i18n-provider";
import { useAuth } from "../auth-provider";
import { tx } from "../i18n-shared";
import { useNotifications } from "../notifications";
import { db } from "../firebase-client";
import { useNewInquiryCount } from "./inquiry-mail";

type DashboardSection = "overview" | "start" | "profile" | "works" | "cv" | "progress" | "threads" | "space" | "notifications" | "recommendations" | "calls" | "brief" | "inquiries" | "viewing" | "credits" | "exhibitions" | "feedback" | "account" | "fairs" | "invites";
const adminRoles = ["super_admin", "editor", "curator", "support", "finance", "moderator"];

export function DashboardSidebar({ active }: { active: DashboardSection }) {
  const { locale } = useLanguage();
  const { user, logout } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const isArtist = profile?.accountType === "artist";
  const canBriefRole = ["curator", "gallery", "director", "institution"].includes(profile?.accountType || "");
  const { unreadCount } = useNotifications(user?.uid);
  const newInquiries = useNewInquiryCount(isArtist ? user?.uid : undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!user || !db) {
      setIsAdmin(false);
      return;
    }
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => {
      const data = snapshot.data();
      setIsAdmin(snapshot.exists() && data?.active === true && adminRoles.includes(String(data.role)));
    }, () => setIsAdmin(false));
  }, [user]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  const displayName = user?.displayName || user?.email?.split("@")[0] || tx(locale, "My u.a.u", "My u.a.u");

  return (
    <aside className="dashboard-nav">
      <span className="dash-label">{tx(locale, "My u.a.u", "My u.a.u")}</span>
      <nav className="dashboard-nav-links" aria-label={tx(locale, "Dashboard navigation", "대시보드 메뉴")}>
        <div className="dashboard-nav-group">
          <span className="dashboard-nav-group-label">{tx(locale, "Your unit", "내 유닛")}</span>
          <Link className={active === "overview" ? "active" : ""} href="/dashboard">
            <FolderKanban size={16} /> {tx(locale, "Overview", "개요")}
          </Link>
          {isArtist && <Link className={active === "works" ? "active" : ""} href="/dashboard/works" aria-current={active === "works" ? "page" : undefined}><ImageIcon size={16} /> {tx(locale, "My works", "내 작품")}</Link>}
          <Link className={active === "profile" ? "active" : ""} href="/dashboard/profile">
            <UserRound size={16} /> {(isArtist ? tx(locale, "Portfolio", "포트폴리오") : tx(locale, "Profile", "프로필"))}
          </Link>
          {isArtist && <Link className={active === "start" ? "active" : ""} href="/dashboard/start"><ListChecks size={16} /> {tx(locale, "Profile steps", "프로필 채우기")}</Link>}
          {isArtist && <Link className={active === "cv" ? "active" : ""} href="/dashboard/cv"><FileText size={16} /> {tx(locale, "CV", "CV")}</Link>}
          {isArtist && <Link className={active === "progress" ? "active" : ""} href="/dashboard/progress"><Sparkles size={16} /> {tx(locale, "Artist tools", "작가 도구")}</Link>}
          {isArtist && <Link className={active === "credits" ? "active" : ""} href="/dashboard/credits"><WandSparkles size={16} /> {tx(locale, "Credits", "크레딧")}</Link>}
          {isArtist && <Link className={active === "invites" ? "active" : ""} href="/dashboard/invites" aria-current={active === "invites" ? "page" : undefined}><Plus size={16} /> {tx(locale, "Invite friends", "친구 초대")}</Link>}
          <Link className={active === "notifications" ? "active" : ""} href="/dashboard/notifications">
            <Bell size={16} /> {tx(locale, "Notifications", "알림")} {unreadCount > 0 && <b>{unreadCount}</b>}
          </Link>
          {isArtist && <Link className={active === "inquiries" ? "active" : ""} href="/dashboard/inquiries"><Mail size={16} /> {tx(locale, "Work inquiries", "작품 문의")} {newInquiries > 0 && <b>{newInquiries}</b>}</Link>}
        </div>
        <div className="dashboard-nav-group">
          <span className="dashboard-nav-group-label">{tx(locale, "Make", "만들기")}</span>
          {(canBriefRole || isAdmin) && <Link className={active === "fairs" ? "active" : ""} href="/dashboard/fairs" aria-current={active === "fairs" ? "page" : undefined}><Store size={16}/>{tx(locale, "Art fairs", "아트페어")}</Link>}
          {canBriefRole && profile?.accessStatus === "approved" && <Link href="/dashboard/organizations"><FolderKanban size={16}/>{tx(locale, "Galleries · projects · open calls", "갤러리 · 프로젝트 · 오픈콜")}</Link>}
          <Link className={active === "threads" ? "active" : ""} href="/dashboard/threads">
            <Boxes size={16} /> {tx(locale, "Thread rooms", "스레드 룸")}
          </Link>
          {isArtist && <Link className={active === "exhibitions" ? "active" : ""} href="/dashboard/exhibitions" aria-current={active === "exhibitions" ? "page" : undefined}>
            <Film size={16} /> {tx(locale, "Exhibition prep & reels", "전시 준비 · 릴스")}
          </Link>}
          {isArtist && <Link className={active === "feedback" ? "active" : ""} href="/dashboard/feedback" aria-current={active === "feedback" ? "page" : undefined}>
            <MessageCircle size={16} /> {tx(locale, "Gallery feedback", "갤러리 피드백")}
          </Link>}
          {isArtist && <><Link className={active === "space" ? "active" : ""} href="/dashboard/virtual-gallery">
            <BookOpen size={16} /> {tx(locale, "Virtual gallery", "가상 갤러리")}
          </Link>
          <Link className={active === "viewing" ? "active" : ""} href="/dashboard/viewing-room"><Eye size={16} /> {tx(locale, "Private viewing room", "비공개 링크 전시")}</Link></>}
        </div>
        <div className="dashboard-nav-group">
          <span className="dashboard-nav-group-label">{tx(locale, "Discover", "탐색")}</span>
          <Link className={active === "recommendations" ? "active" : ""} href="/dashboard/recommendations">
            <WandSparkles size={16} /> {tx(locale, "For you", "당신을 위한 추천")}
          </Link>
          <Link className={active === "calls" ? "active" : ""} href="/dashboard/calls" aria-current={active === "calls" ? "page" : undefined}>
            <Bookmark size={16} /> {tx(locale, "Saved calls", "저장한 공고")}
          </Link>
          <Link href="/works">
            <Bookmark size={16} /> {tx(locale, "Explore works", "작품 둘러보기")}
          </Link>
          <Link href="/projects">
            <Plus size={16} /> {tx(locale, "Projects", "프로젝트")}
          </Link>
          {(isAdmin || canBriefRole) && <Link className={active === "brief" ? "active" : ""} href="/dashboard/brief">
            <ArrowUpRight size={16} /> {tx(locale, "Curatorial brief", "기획 브리프")}
          </Link>}
          {isAdmin && <Link href="/admin"><ShieldCheck size={16} /> {tx(locale, "Admin", "관리자")}</Link>}
        </div>
      </nav>
      <div className="dash-bottom">
        <span>{displayName}</span>
        {user?.email && <small>{user.email}</small>}
        <Link href="/dashboard/account" aria-current={active === "account" ? "page" : undefined}>{tx(locale, "My account", "내 계정")}</Link>
        <button className="dashboard-signout" type="button" onClick={handleLogout}>
          <LogOut size={14} /> {tx(locale, "Sign out", "로그아웃")}
        </button>
        <Link href="/">
          {tx(locale, "Back to public site", "공개 사이트로 돌아가기")} <ArrowUpRight size={14} />
        </Link>
      </div>
    </aside>
  );
}
