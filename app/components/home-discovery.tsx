"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageSection, SectionHeading } from "../components";
import { usePublicArchive } from "../public-archive";
import { useSitePageContent } from "../site-page-content";
import { HomeWorks } from "./home-live-works";
import { NewlyConnected } from "./newly-connected";
import { tx, type Locale } from "../i18n-shared";

export function HomeDiscovery({ locale }: { locale: Locale }) {
  const { artists, loading, error, retry } = usePublicArchive();
  const { content } = useSitePageContent();
  const hasWorks = artists.some((artist) => artist.siteWorks?.some((work) => work.id && work.title && work.imageUrl));
  const showWorks = !content.hiddenSections.includes("works");
  const showArtists = !content.hiddenSections.includes("artists");
  if (!showWorks && !showArtists) return null;
  if (loading || error || !artists.length) return <PageSection sectionId={showWorks ? "works" : "artists"}><section className="page-wrap catalogue-archive-notice" aria-live="polite"><div><h2>{loading ? tx(locale, "Opening the archive…", "아카이브를 열고 있습니다…") : error ? tx(locale, "The archive could not be opened.", "아카이브를 불러오지 못했습니다.") : tx(locale, "Our artist archive is in preparation.", "아티스트 아카이브를 준비하고 있습니다.")}</h2><p>{loading ? tx(locale, "Loading artists and works.", "작가와 작품을 불러오고 있습니다.") : error ? tx(locale, "Please try again in a moment.", "잠시 후 다시 시도해 주세요.") : tx(locale, "When artist profiles and works are ready to be shared, you will find them here. In the meantime, learn how to take part in U.A.U.", "작가의 프로필과 작품이 공개되면 이곳에서 만나볼 수 있습니다. 그동안 U.A.U에 함께하는 방법을 알아보세요.")}</p></div>{error && <button type="button" className="button button-outline" onClick={retry}>{tx(locale, "Try again", "다시 시도")}</button>}</section></PageSection>;
  return <>{hasWorks && showWorks && <PageSection sectionId="works"><section className="page-wrap section-space works-section"><SectionHeading title={tx(locale, "Works to spend time with", "천천히 들여다볼 작품")} action={tx(locale, "All works", "모든 작품 보기")} href="/works" /><HomeWorks locale={locale} /></section></PageSection>}{showArtists && <PageSection sectionId="artists"><section className="page-wrap section-space"><SectionHeading title={tx(locale, "Artist portfolios", "작가 포트폴리오")} action={tx(locale, "All artists", "모든 아티스트")} href="/artists" /><NewlyConnected locale={locale} /></section></PageSection>}</>;
}
