"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MetaLine } from "../components";
import { DashboardSidebar } from "./dashboard-sidebar";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { createArtistApplication, useArtistMembership, useUserProfile } from "../profile";
import { getReviewStatus, getStartChecklist, type ReviewState, type StartChecklistItem } from "../artist-progress";
import { useInquiryAddress, useNewInquiryCount } from "./inquiry-mail";
import { VerifyEmail } from "./verify-email";
import "../artist-growth.css";
import { PortfolioShare } from "../components/portfolio-share";

// Names the sign-in method actually used instead of assuming Google.
function signInLabel(providers: string[], locale: "en" | "ko") {
  if (providers.includes("google.com")) return tx(locale, "Signed in with Google", "Google 계정으로 로그인됨");
  if (providers.includes("oidc.kakao")) return tx(locale, "Signed in with Kakao", "카카오 계정으로 로그인됨");
  if (providers.includes("oidc.naver")) return tx(locale, "Signed in with Naver", "네이버 계정으로 로그인됨");
  if (providers.includes("password")) return tx(locale, "Signed in with email", "이메일로 로그인됨");
  return tx(locale, "Signed in", "로그인됨");
}

function getInitials(value: string) {
  return value.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U";
}

export default function DashboardPage() {
  const { locale } = useLanguage();
  const { user, loading } = useAuth();
  const { profile, loading: profileLoading } = useUserProfile(user?.uid);
  const { artist: application, loading: applicationLoading } = useArtistMembership(user?.uid);
  const router = useRouter();
  const [emailVerified, setEmailVerified] = useState(false);
  const markVerified = useCallback(() => setEmailVerified(true), []);
  const isArtist = profile?.accountType === "artist";
  useInquiryAddress(user, isArtist && Boolean(profile?.publicSlug), user?.emailVerified || emailVerified);
  const newInquiries = useNewInquiryCount(isArtist ? user?.uid : undefined);

  useEffect(() => {
    if (!loading && !user) router.replace(window.location.hash === "#crew" ? "/login?intent=crew" : "/login");
    if (!loading && !profileLoading && user && !profile?.onboardingCompleted) router.replace("/onboarding");
  }, [loading, profile, profileLoading, router, user]);

  if (loading || profileLoading || !user || !profile?.onboardingCompleted) {
    return <main className="dashboard-page"><div className="auth-guard">{tx(locale, "Checking your account…", "계정을 확인하고 있습니다…")}</div></main>;
  }

  const displayName = profile.displayName || user.displayName || user.email?.split("@")[0] || tx(locale, "My u.a.u", "My u.a.u");
  const initials = getInitials(user.displayName || user.email || "u.a.u");
  return <main className="dashboard-page"><div className="dashboard-wrap"><DashboardSidebar active="overview" /><section className="dashboard-main"><div className="dashboard-top"><div><MetaLine>{tx(locale, "MY U.A.U / OVERVIEW", "MY U.A.U / 개요")}</MetaLine><h1>{tx(locale, <>Good to see you<br /><em>back.</em></>, <>다시 만나서<br /><em>반갑습니다.</em></>)}</h1></div><div className="profile-chip"><span className="artist-avatar tone-blue">{initials}</span><span>{displayName}</span></div></div><div className="dashboard-notice"><span><i /> {signInLabel(user.providerData.map((item) => item.providerId), locale)}</span>{user.email && <span className="dashboard-account-email">{user.email}</span>}</div><VerifyEmail user={user} locale={locale} onVerified={markVerified} />{newInquiries > 0 && <section className="verify-email"><strong>{tx(locale, newInquiries === 1 ? "You have a new inquiry." : `You have ${newInquiries} new inquiries.`, `새 문의가 ${newInquiries}개 있어요.`)}</strong><Link className="button button-blue" href="/dashboard/inquiries">{tx(locale, "Read", "문의 보기")}</Link></section>}<div className="dashboard-grid">{profile.accountType === "artist" ? <><StartChecklist profile={profile} locale={locale} /><CrewApplication uid={user.uid} profile={profile} application={application} loading={applicationLoading} locale={locale} /></> : <div className="dash-card wide"><MetaLine>{tx(locale, "RECENT ACTIVITY", "최근 활동")}</MetaLine><h2>{tx(locale, "Your live activity will appear here.", "실시간 활동이 이곳에 나타납니다.")}</h2><p>{tx(locale, "There is no activity to show yet.", "아직 표시할 활동이 없습니다.")}</p></div>}</div></section></div></main>;
}

function CrewApplication({ uid, profile, application, loading, locale }: {
  uid: string;
  profile: NonNullable<ReturnType<typeof useUserProfile>["profile"]>;
  application: ReturnType<typeof useArtistMembership>["artist"];
  loading: boolean;
  locale: "en" | "ko";
}) {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const canApply = profile.sitePublished && profile.publicSlug;

  async function apply() {
    if (!canApply || submitting || submitted || application || loading) return;
    setSubmitting(true);
    setError(false);
    try {
      await createArtistApplication(uid, {
        name: profile.displayName || "",
        artistName: profile.artistName,
        country: profile.country || "",
        basedInCity: profile.basedInCity || "",
        practice: profile.practice || "",
        bio: profile.bio,
      });
      setSubmitted(true);
    } catch {
      setError(true);
    } finally {
      setSubmitting(false);
    }
  }

  return <section id="crew" className="dash-card wide">
    <h2>{tx(locale, "U.A.U crew", "U.A.U 크루")}</h2>
    {loading ? <p role="status">{tx(locale, "Checking your crew status…", "크루 지원 상태를 확인하는 중입니다.")}</p>
      : application || profile.verificationStatus === "approved" ? <ReviewCard application={application} profile={profile} locale={locale} />
      : submitted ? <p role="status">{tx(locale, "Your application was submitted.", "크루 지원이 접수됐습니다.")}</p>
      : <>
        <p>{tx(locale, "UNFRAME reviews your portfolio for participation in the artist crew.", "UNFRAME이 포트폴리오를 검토해 크루 합류 여부를 안내합니다.")}</p>
        {canApply ? <button type="button" className="button button-blue" onClick={() => void apply()} disabled={submitting}>{submitting ? tx(locale, "Submitting…", "접수 중…") : tx(locale, "Apply to the crew", "크루 지원하기")}</button>
          : <Link className="text-link" href="/dashboard/profile">{tx(locale, "Publish your portfolio first", "포트폴리오 먼저 공개하기")} <ArrowUpRight size={14} /></Link>}
        {error && <p role="alert">{tx(locale, "Your application could not be submitted. Try again.", "지원서를 접수하지 못했습니다. 다시 시도해 주세요.")}</p>}
      </>}
  </section>;
}

const checklistCopy: Record<StartChecklistItem["id"], { en: string; ko: string; hintEn: string; hintKo: string }> = {
  basics: { en: "Artist details", ko: "작가 정보", hintEn: "Name, practice, city and a short bio of 40+ characters", hintKo: "이름, 활동 분야, 도시, 40자 이상의 소개" },
  works: { en: "Three selected works", ko: "대표작 3점", hintEn: "Each with a title and an image", hintKo: "제목과 이미지를 함께 올려 주세요" },
  inquiries: { en: "Accept inquiries", ko: "문의 받기 켜기", hintEn: "Optional · receive inquiries by email", hintKo: "선택 · 문의를 이메일로 받습니다" },
  publish: { en: "Publish your page", ko: "작가 페이지 공개", hintEn: "Open your page to visitors and search", hintKo: "방문자와 검색에 페이지를 엽니다" },
};

const reviewCopy: Record<Exclude<ReviewState, "none">, { en: string; ko: string; bodyEn: string; bodyKo: string }> = {
  preparing: { en: "Your review starts with your details.", ko: "검토는 작가 정보부터 시작됩니다.", bodyEn: "Reviewers look at your artist details and three selected works together. Fill these in first; you can publish and receive inquiries in the meantime.", bodyKo: "검토자는 작가 정보와 대표작 3점을 함께 봅니다. 먼저 채워 주세요. 검토 중에도 페이지 공개와 문의 받기는 그대로 할 수 있습니다." },
  "in-review": { en: "U.A.U is reviewing your page.", ko: "U.A.U가 페이지를 검토하고 있어요.", bodyEn: "Everything reviewers need is in place. You can keep editing, publishing and receiving inquiries while you wait.", bodyKo: "검토에 필요한 내용이 모두 준비됐습니다. 기다리는 동안에도 편집, 공개, 문의 받기는 그대로 할 수 있습니다." },
  approved: { en: "You are a verified U.A.U artist.", ko: "U.A.U 인증 작가입니다.", bodyEn: "Your number is on your page, and the second gallery room and square beam are open in Growth.", bodyKo: "작가 번호가 페이지에 표시되고, 성장 탭에서 가상 갤러리 2번째 방과 사각 조명이 열립니다." },
  "on-hold": { en: "Your review is on hold.", ko: "검토가 보류되었습니다.", bodyEn: "Check your notifications for what to add, update your page, then contact U.A.U to be reviewed again.", bodyKo: "알림에서 보완할 내용을 확인하고 페이지를 수정한 뒤, U.A.U에 다시 검토를 요청해 주세요." },
};

// Makes the U.A.U review visible: what is checked, where it stands, and that
// publishing never waits on it.
function ReviewCard({ application, profile, locale }: { application: ReturnType<typeof useArtistMembership>["artist"]; profile: NonNullable<ReturnType<typeof useUserProfile>["profile"]>; locale: "en" | "ko" }) {
  const status = getReviewStatus(application, profile);
  if (status.state === "none") return null;
  const copy = reviewCopy[status.state];
  const label = { preparing: tx(locale, "Preparing", "준비 중"), "in-review": tx(locale, "In review", "검토 중"), approved: status.artistId || tx(locale, "Verified", "인증 완료"), "on-hold": tx(locale, "On hold", "보류") }[status.state];
  return <div className={`dash-card wide review-card is-${status.state}`}><MetaLine>{tx(locale, "U.A.U REVIEW", "U.A.U 검토")} · {label}</MetaLine><h2>{tx(locale, copy.en, copy.ko)}</h2><p>{tx(locale, copy.bodyEn, copy.bodyKo)}</p>{status.state === "approved" ? <Link className="dash-card-link" href="/dashboard/progress">{tx(locale, "Open Growth", "성장 탭 열기")} <ArrowRight size={13} /></Link> : status.state === "on-hold" ? <Link className="dash-card-link" href="/dashboard/notifications">{tx(locale, "Open notifications", "알림 보기")} <ArrowRight size={13} /></Link> : status.state === "preparing" ? <Link className="dash-card-link" href="/dashboard/profile">{tx(locale, "Edit profile", "프로필 편집")} <ArrowRight size={13} /></Link> : null}</div>;
}

// Replaces the empty activity card until the artist page is ready to share.
function StartChecklist({ profile, locale }: { profile: NonNullable<ReturnType<typeof useUserProfile>["profile"]>; locale: "en" | "ko" }) {
  const checklist = getStartChecklist(profile);
  if (profile.sitePublished && profile.publicSlug) {
    return <section className="dash-card wide start-checklist is-complete">
      <h2>{tx(locale, "Your portfolio is public.", "포트폴리오를 공개했습니다.")}</h2>
      <PortfolioShare slug={profile.publicSlug} locale={locale} />
      <Link className="text-link" href={`/artist/${encodeURIComponent(profile.publicSlug)}`}>{tx(locale, "View public portfolio", "공개 포트폴리오 보기")} <ArrowUpRight size={14} /></Link>
      <Link className="text-link" href="/dashboard/profile">{tx(locale, "Edit portfolio", "포트폴리오 편집")} <ArrowUpRight size={14} /></Link>
    </section>;
  }
  return <div className="dash-card wide start-checklist"><MetaLine>{tx(locale, "GETTING STARTED", "시작하기")} · {checklist.doneCount}/{checklist.total}</MetaLine><h2>{tx(locale, "Build your public portfolio.", "공개 포트폴리오 만들기")}</h2><div className="start-progress" role="progressbar" aria-valuemin={0} aria-valuemax={checklist.total} aria-valuenow={checklist.doneCount} aria-label={tx(locale, "Getting started progress", "시작하기 진행률")}><i style={{ width: `${checklist.doneCount / checklist.total * 100}%` }} /></div><ol>{checklist.items.map((item) => { const copy = checklistCopy[item.id]; return <li key={item.id} className={item.done ? "is-done" : ""}><span className="start-mark" aria-hidden="true">{item.done ? <Check size={13} /> : null}</span><div><strong>{tx(locale, copy.en, copy.ko)}</strong><small>{tx(locale, copy.hintEn, copy.hintKo)}</small></div>{item.done ? <span className="start-status">{tx(locale, "Done", "완료")}</span> : <Link className="dash-card-link" href={item.id === "works" ? "/dashboard/works" : item.id === "basics" ? "/dashboard/profile" : "/dashboard/profile#contact"}>{item.id === "works" ? tx(locale, "Add works", "작품 등록") : tx(locale, "Edit profile", "프로필 편집")} <ArrowRight size={13} /></Link>}</li>; })}</ol></div>;
}
