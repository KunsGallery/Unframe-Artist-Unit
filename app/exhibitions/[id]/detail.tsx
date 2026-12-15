"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { Breadcrumb, MetaLine } from "../../components";
import { db } from "../../firebase-client";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { normalizeExhibition, useExhibitionArtists, usePublishedGalleries, type ExhibitionRecord } from "../../organizations";
import { MovingBanner } from "../../components/moving-banner";

// initialData is the server-rendered published exhibition; the snapshot keeps it live.
export default function ExhibitionDetailPage({ initialData = null }: { initialData?: Record<string, unknown> | null }) {
  const { locale } = useLanguage();
  const id = useParams<{ id: string }>()?.id;
  const [exhibition, setExhibition] = useState<ExhibitionRecord | null>(initialData && id ? normalizeExhibition(id, initialData) : null);
  const [loading, setLoading] = useState(!initialData);
  const { galleries } = usePublishedGalleries();
  const { artists, loading: artistsLoading, error: artistsError } = useExhibitionArtists(exhibition?.artistSlugs || []);
  useEffect(() => {
    if (!db || !id) { setLoading(false); return; }
    return onSnapshot(doc(db, "exhibitions", id), (snapshot) => {
      setExhibition(snapshot.exists() && snapshot.data().published === true ? normalizeExhibition(snapshot.id, snapshot.data()) : null);
      setLoading(false);
    }, () => setLoading(false));
  }, [id]);
  if (loading && !exhibition) return <main className="page-wrap inner-page"><p>{tx(locale, "Opening exhibition…", "전시를 불러오는 중…")}</p></main>;
  if (!exhibition) return <main className="page-wrap inner-page"><p>{tx(locale, "This exhibition is not public.", "이 전시는 공개되어 있지 않습니다.")}</p><Link href="/projects">{tx(locale, "All exhibitions", "모든 전시")}</Link></main>;
  const gallery = galleries.find((item) => item.id === exhibition.galleryId);
  return <main><div className="page-wrap inner-page"><Breadcrumb current={exhibition.title}/><Link className="back-link" href="/projects"><ArrowLeft size={15}/>{tx(locale, "Projects & exhibitions", "프로젝트와 전시")}</Link>
    <div className="public-record-heading"><MetaLine>{exhibition.kind === "opencall" ? "OPEN CALL" : exhibition.kind === "project" ? "PROJECT" : "EXHIBITION"} · {exhibition.year}</MetaLine><h1>{exhibition.title}</h1></div>
    <div className="uau-share-row">
      <span>{[exhibition.startDate, exhibition.endDate].filter(Boolean).join(" – ")}</span>
      {gallery && <Link href={`/galleries/${encodeURIComponent(gallery.id)}`} className="text-link">{tx(locale, "Organized by", "기획 갤러리")} · {gallery.name}<ArrowUpRight size={14}/></Link>}
    </div>
    <MovingBanner value={exhibition.movingBanner} locale={locale} placement="hero"/>
    <div className="public-record-heading"><p>{exhibition.description}</p></div>
    <MovingBanner value={exhibition.movingBanner} locale={locale} placement="about"/>
    <section className="public-record-section"><h2>{tx(locale, "Participating artists", "참여 아티스트")}</h2><p role="status">{artistsLoading ? tx(locale, "Opening participants…", "참여 작가를 불러오는 중…") : artistsError ? tx(locale, "Some profiles are unavailable.", "일부 작가 프로필을 확인할 수 없습니다.") : ""}</p><div className="public-record-list">{exhibition.artistSlugs.map((slug) => { const artist = artists.find((item) => item.slug === slug); return artist ? <Link className="public-record-row" href={`/artist/${slug}`} key={slug}><span>ARTIST</span><div><h2>{artist.artistName || artist.displayName}</h2><p>{artist.practice || ""}</p></div><ArrowUpRight size={18}/></Link> : null; })}</div>{!exhibition.artistSlugs.length && <p>{tx(locale, "Participants will be listed after confirmation.", "참여자가 확인되면 이곳에 표시됩니다.")}</p>}</section>
    <section className="public-record-section"><h2>{tx(locale, "Exhibited works", "전시 작품")}</h2><div className="public-record-list">{(exhibition.workRefs || []).map(ref => { const artist = artists.find(item => item.slug === ref.artistSlug); const work = artist?.siteWorks?.find(item => item.id === ref.workId && item.title && item.imageUrl); return work && artist ? <Link className="public-record-row" key={`${ref.artistSlug}~${ref.workId}`} href={`/works/${encodeURIComponent(`${ref.artistSlug}~${ref.workId}`)}`}><img src={work.thumbnailImageUrl || work.imageUrl} alt="" width={64} height={64} loading="lazy" style={{objectFit:"cover"}}/><div><h3>{work.title}</h3><p>{artist.artistName || artist.displayName} · {work.year}</p></div><ArrowUpRight size={18}/></Link> : null; })}</div>{!exhibition.workRefs?.length && <p>{tx(locale, "Works will appear when the organizer links them.", "운영자가 작품을 연결하면 이곳에 표시됩니다.")}</p>}</section>
    <MovingBanner value={exhibition.movingBanner} locale={locale} placement="works"/><MovingBanner value={exhibition.movingBanner} locale={locale} placement="contact"/>
  </div></main>;
}
