"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { ArtImage, Breadcrumb, MetaLine } from "../../components";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import type { ArtistSiteWork, PublicProfile } from "../../profile";
import { ArchiveConnections } from "../../components/archive-connections";
import { WorkInquiry } from "./work-inquiry";
import { useAuth } from "../../auth-provider";
import { hasWorkSize, withWorkSize } from "../../artist/artist-intake";
import { PinnedRoom, RoomPreview } from "../../room-preview/room-preview";
import { activeSealTier } from "../../membership-seal";
import { useTrialPass } from "../../invites/member-tools";

type WorkRecord = { work: ArtistSiteWork; profile: PublicProfile };

function findWork(profile: PublicProfile | null | undefined, workId: string): WorkRecord | null {
  const work = profile?.published && !profile.isDemonstration ? profile.siteWorks?.find((item) => item.id === workId && item.title && item.imageUrl) : null;
  return profile && work ? { profile, work } : null;
}

// initialProfile is the server-rendered published profile; the snapshot keeps it live.
export default function WorkDetail({ initialProfile = null }: { initialProfile?: PublicProfile | null }) {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const initialRecord = params?.id?.includes("~") ? findWork(initialProfile, params.id.slice(params.id.indexOf("~") + 1)) : null;
  const [record, setRecord] = useState<WorkRecord | null>(initialRecord);
  const [loading, setLoading] = useState(!initialRecord);
  const [error, setError] = useState<string | null>(null);
  // An invited artist's 30 days of member tools open the member rooms for visitors too.
  const trialOpen = useTrialPass(record?.profile.ownerUid);
  const id = params?.id;

  useEffect(() => {
    if (!id || !db || !id.includes("~")) {
      setLoading(false);
      return;
    }
    const separator = id.indexOf("~");
    const slug = id.slice(0, separator);
    const workId = id.slice(separator + 1);
    return onSnapshot(doc(db, "public_profiles", slug), (snapshot) => {
      const profile = snapshot.exists() ? ({ slug: snapshot.id, ...snapshot.data() } as PublicProfile) : null;
      setRecord(findWork(profile, workId));
      setLoading(false);
      setError(null);
    }, (snapshotError) => {
      // Keep the server-rendered work if the live listener fails.
      if (!initialRecord) setError(snapshotError.message);
      setLoading(false);
    });
  }, [id]);

  if (loading && !record) return <main className="page-wrap inner-page"><p>{tx(locale, "Opening work…", "작품을 불러오는 중…")}</p></main>;
  if (!record) return <main className="page-wrap inner-page"><Breadcrumb current={tx(locale, "Work", "작품")} /><div className="empty-state"><h1>{error ? tx(locale, "This work could not be loaded.", "작품을 불러오지 못했습니다.") : tx(locale, "This work is not available.", "이 작품은 현재 공개되어 있지 않습니다.")}</h1><Link href="/works" className="text-link">{tx(locale, "Browse works", "작품 둘러보기")}</Link></div></main>;

  const { work, profile } = record;
  const related = (profile.siteWorks || []).filter((item) => item.id && item.id !== work.id && item.title && item.imageUrl).slice(0, 3);
  return <main><div className="page-wrap inner-page work-detail"><Breadcrumb current={work.title} /><Link className="back-link" href="/works"><ArrowLeft size={15} /> {tx(locale, "All works", "모든 작품")}</Link><section className="work-detail-grid"><div className="detail-work-art"><ArtImage className="detail-work-image" src={work.displayImageUrl || work.imageUrl} thumbnailSrc={work.thumbnailImageUrl} displayWidth={work.displayImageWidth} thumbnailWidth={work.thumbnailImageWidth} loading="eager" label={work.title} /></div><div className="work-detail-copy"><MetaLine>{work.medium || tx(locale, "Work", "작품")}{work.year ? ` · ${work.year}` : ""}</MetaLine><h1>{work.title}</h1><Link href={`/artist/${profile.slug}`} className="work-artist-link">{profile.artistName || profile.displayName} <ArrowUpRight size={15} /></Link><div className="work-detail-rule" /><div className="work-facts"><div><span>{tx(locale, "Year", "제작연도")}</span><strong>{work.year || "—"}</strong></div><div><span>{tx(locale, "Medium", "재료 / 매체")}</span><strong>{work.medium || "—"}</strong></div><div><span>{tx(locale, "Dimensions", "규격")}</span><strong>{work.dimensions || "—"}</strong></div></div><RoomPreview work={work} artist={profile.artistName || profile.displayName || ""} locale={locale} paid={Boolean(activeSealTier(profile.membership)) || trialOpen} />{user?.uid === profile.ownerUid && !hasWorkSize(withWorkSize(work)) && <p className="room-preview-hint"><Link href={`/dashboard/works?edit=${encodeURIComponent(work.id)}`}>{tx(locale, "Add the size and visitors can see this work in a room.", "작품 크기를 입력하면 방문자가 공간에 걸어 볼 수 있어요.")}</Link></p>}<WorkInquiry work={work} profile={profile} locale={locale} /></div></section><PinnedRoom work={work} locale={locale} /><ArchiveConnections artistSlug={profile.slug} workId={work.id}/>{related.length > 0 && <section className="public-record-section">
    <h2>{tx(locale, "More works by this artist", "이 작가의 다른 작품")}</h2>
    <div className="public-record-list">{related.map((item) => (
      <Link className="public-record-row" key={item.id} href={`/works/${encodeURIComponent(`${profile.slug}~${item.id}`)}`}>
        <img src={item.thumbnailImageUrl || item.imageUrl} alt="" width={64} height={64} loading="lazy" style={{ objectFit: "cover" }} />
        <div><h3>{item.title}</h3><p>{[item.year, item.medium].filter(Boolean).join(" · ")}</p></div><ArrowUpRight size={15} />
      </Link>
    ))}</div>
  </section>}<section className="work-detail-footer"><span>u.a.u / UNFRAME ART UNION</span><Link href={`/artist/${profile.slug}`} className="text-link">{tx(locale, "View artist portfolio", "작가 포트폴리오 보기")} <ArrowUpRight size={14} /></Link></section></div></main>;
}
