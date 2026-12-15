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
import { useExhibitionArtists, usePublishedExhibitions, type GalleryRecord } from "../../organizations";
import { MovingBanner } from "../../components/moving-banner";

// initialData is the server-rendered published gallery; the snapshot keeps it live.
export default function GalleryDetailPage({ initialData = null }: { initialData?: Record<string, unknown> | null }) {
  const { locale } = useLanguage();
  const id = useParams<{ id: string }>()?.id;
  const [gallery, setGallery] = useState<GalleryRecord | null>(initialData && id ? ({ ...initialData, id } as GalleryRecord) : null);
  const [loading, setLoading] = useState(!initialData);
  const { exhibitions } = usePublishedExhibitions();
  const galleryExhibitions = exhibitions.filter((item) => item.galleryId === id && item.kind !== "opencall");
  const { artists } = useExhibitionArtists(galleryExhibitions.flatMap((item) => item.artistSlugs));
  useEffect(() => {
    if (!db || !id) { setLoading(false); return; }
    return onSnapshot(doc(db, "galleries", id), (snapshot) => {
      setGallery(snapshot.exists() && snapshot.data().published === true ? ({ id: snapshot.id, ...snapshot.data() } as GalleryRecord) : null);
      setLoading(false);
    }, () => setLoading(false));
  }, [id]);
  if (loading && !gallery) return <main className="page-wrap inner-page"><p>{tx(locale, "Opening gallery…", "갤러리를 불러오는 중…")}</p></main>;
  if (!gallery) return <main className="page-wrap inner-page"><p>{tx(locale, "This gallery is not public.", "이 갤러리는 공개되어 있지 않습니다.")}</p><Link href="/galleries">{tx(locale, "All galleries", "모든 갤러리")}</Link></main>;
  return <main><div className="page-wrap inner-page">
    <Breadcrumb current={gallery.name}/><Link className="back-link" href="/galleries"><ArrowLeft size={15}/>{tx(locale, "All galleries", "모든 갤러리")}</Link>
    <div className="public-record-heading"><MetaLine>GALLERY · {gallery.city}</MetaLine><h1>{gallery.name}</h1></div>
    <MovingBanner value={gallery.movingBanner} locale={locale} placement="hero"/>
    <div className="public-record-heading"><p>{gallery.description}</p></div>
    <MovingBanner value={gallery.movingBanner} locale={locale} placement="about"/>
    <section className="public-record-section"><h2>{tx(locale, "Exhibitions", "전시")}</h2><div className="public-record-list">{galleryExhibitions.map((item) => <Link className="public-record-row" href={`/exhibitions/${item.id}`} key={item.id}><span>{item.year}</span><div><h2>{item.title}</h2><p>{item.description}</p></div><ArrowUpRight size={18}/></Link>)}</div></section>
    {artists.length > 0 && <section className="public-record-section">
      <h2>{tx(locale, "Artists in these exhibitions", "이 갤러리 전시에 참여한 작가")}</h2>
      <div className="public-record-list">{artists.map((artist) => (
        <Link className="public-record-row" href={`/artist/${encodeURIComponent(artist.slug)}`} key={artist.slug}>
          <span>{artist.practice}</span><div><h3>{artist.artistName || artist.displayName}</h3></div><ArrowUpRight size={16} />
        </Link>
      ))}</div>
    </section>}
    <MovingBanner value={gallery.movingBanner} locale={locale} placement="works"/>
    <MovingBanner value={gallery.movingBanner} locale={locale} placement="contact"/>
    {gallery.websiteUrl && <a className="text-link" href={gallery.websiteUrl} target="_blank" rel="noopener noreferrer">{tx(locale, "Gallery website", "갤러리 웹사이트")}<ArrowUpRight size={14}/></a>}
  </div></main>;
}
