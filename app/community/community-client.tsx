"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { doc, getDoc, onSnapshot, type Timestamp } from "firebase/firestore";
import { useAuth } from "../auth-provider";
import { UauSeal } from "../components/uau-seal";
import { db } from "../firebase-client";
import { useLanguage } from "../i18n-provider";
import { tx, type Locale } from "../i18n-shared";
import { useUserProfile, type UauUserProfile } from "../profile";
import { canReadCommunity, canWriteCommunity, isTeamAuthor, nameMark, teamAuthorLabel, type CommunityBoard } from "./community-model";

export type CommunityPost = {
  id: string;
  authorUid: string;
  authorName: string;
  authorSlug: string;
  board: CommunityBoard;
  title: string;
  body: string;
  pollOptions?: string[];
  commentCount: number;
  reportCount: number;
  pinned: boolean;
  hidden: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
};

export type CommunityComment = {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorSlug: string;
  body: string;
  reportCount: number;
  hidden: boolean;
  createdAt?: Timestamp | null;
};

const communityAdminRoles = ["super_admin", "editor", "curator", "moderator", "support"];

export type CommunityAccess = {
  loading: boolean;
  uid: string | null;
  profile: UauUserProfile | null;
  isAdmin: boolean;
  canRead: boolean;
  canWrite: boolean;
  authorName: string;
  authorSlug: string;
};

export function useCommunityAccess(): CommunityAccess {
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(true);
  useEffect(() => {
    if (!db || !user) { setIsAdmin(false); setAdminLoading(false); return; }
    setAdminLoading(true);
    return onSnapshot(doc(db, "admins", user.uid), (snapshot) => {
      setIsAdmin(snapshot.exists() && snapshot.data()?.active === true && communityAdminRoles.includes(String(snapshot.data()?.role)));
      setAdminLoading(false);
    }, () => { setIsAdmin(false); setAdminLoading(false); });
  }, [user]);
  const loading = authLoading || (Boolean(user) && (profileLoading || adminLoading));
  return {
    loading,
    uid: user?.uid || null,
    profile,
    isAdmin,
    canRead: Boolean(user) && canReadCommunity(profile, isAdmin),
    canWrite: Boolean(user) && canWriteCommunity(profile),
    // Exactly as stored, because the rules compare it with the account fields.
    authorName: profile?.artistName?.trim() ? profile.artistName : profile?.displayName?.trim() ? profile.displayName : "",
    authorSlug: profile?.publicSlug || "",
  };
}

type MarkProfile = { membership?: unknown; verificationStatus?: unknown };
const markCache = new Map<string, Promise<MarkProfile | null>>();

function loadMarkProfile(slug: string) {
  if (!db || !slug) return Promise.resolve(null);
  if (!markCache.has(slug)) {
    const firestore = db;
    markCache.set(slug, getDoc(doc(firestore, "public_profiles", slug)).then((snapshot) => (snapshot.exists() ? (snapshot.data() as MarkProfile) : null)).catch(() => null));
  }
  return markCache.get(slug)!;
}

/** The author's name with the one mark that may stand beside it. */
export function AuthorName({ name, slug, locale, unframe = false }: { name: string; slug: string; locale: Locale; unframe?: boolean }) {
  const [profile, setProfile] = useState<MarkProfile | null>(null);
  useEffect(() => {
    let active = true;
    if (!slug) { setProfile(null); return; }
    loadMarkProfile(slug).then((next) => { if (active) setProfile(next); });
    return () => { active = false; };
  }, [slug]);
  const team = unframe || isTeamAuthor(name, slug);
  const mark = team ? null : nameMark(profile);
  const label = team ? <span className="community-team-author">{teamAuthorLabel}</span> : slug ? <Link href={`/artist/${slug}`}>{name}</Link> : <span>{name}</span>;
  return <span className="community-author">{label}{(mark === "member" || mark === "founding") && <UauSeal membership={profile?.membership} size={14} locale={locale} />}{mark === "crew" && <img className="community-crew-mark" src="/assets/uau-logo-mark.png" alt="u.a.u" title={tx(locale, "U.A.U crew artist", "U.A.U 크루 작가")} width={26} height={10} />}</span>;
}

export function formatCommunityDate(value: Timestamp | null | undefined, locale: Locale) {
  if (!value) return tx(locale, "just now", "방금");
  return value.toDate().toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function sortPosts(posts: CommunityPost[]) {
  return [...posts].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) - (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER));
}

/** Shown in place of the community to anyone who is not an artist. */
export function CommunityGate({ access }: { access: CommunityAccess }) {
  const { locale } = useLanguage();
  if (access.loading) return <main className="community-page"><div className="auth-guard"><RefreshCw className="spin" size={18} /> {tx(locale, "Opening the community…", "커뮤니티를 여는 중…")}</div></main>;
  if (!access.uid) return <main className="community-page"><section className="community-gate"><span className="meta-line">U.A.U COMMUNITY</span><h1>{tx(locale, "For U.A.U artists", "U.A.U 작가들의 자리")}</h1><p>{tx(locale, "The community is open to artist accounts. Sign in to come in.", "커뮤니티는 작가 계정만 들어올 수 있어요. 로그인하고 들어와 주세요.")}</p><Link className="button button-blue" href="/login">{tx(locale, "Sign in", "로그인")}</Link></section></main>;
  return <main className="community-page"><section className="community-gate"><span className="meta-line">U.A.U COMMUNITY</span><h1>{tx(locale, "Artists only, for now", "지금은 작가만 들어와요")}</h1><p>{tx(locale, "The community is a room for artists. Gallery, curator and collector accounts can't open it.", "커뮤니티는 작가들끼리 쓰는 방이라 갤러리, 큐레이터, 컬렉터 계정으로는 열리지 않아요.")}</p><Link className="text-link" href="/">{tx(locale, "Back to U.A.U", "U.A.U로 돌아가기")}</Link></section></main>;
}

/** Why a signed-in artist can read but not write yet. */
export function WriteNotice({ access }: { access: CommunityAccess }) {
  const { locale } = useLanguage();
  if (access.canWrite && access.authorName) return null;
  if (access.canWrite) return <p className="community-notice">{tx(locale, "Add your artist name to your profile to start writing.", "프로필에 작가명을 넣으면 글을 쓸 수 있어요.")} <Link href="/dashboard/profile">{tx(locale, "Open profile", "프로필 열기")}</Link></p>;
  if (access.isAdmin) return null;
  return <p className="community-notice">{tx(locale, "You can read and vote now. Posts and comments open once your crew review is done.", "지금은 읽고 투표할 수 있어요. 크루 심사를 마치면 글과 댓글을 쓸 수 있어요.")} <Link href="/dashboard/start">{tx(locale, "Fill in your profile", "프로필 채우러 가기")}</Link></p>;
}
