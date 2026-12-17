"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLanguage } from "../i18n-provider";
import { tx } from "../i18n-shared";
import { useSearchableArchive } from "../archive-search";
import { UauSeal } from "../components/uau-seal";
import { ActivityLine } from "../components/activity-marks";
import { publicWorks } from "../public-artist-page";
import "../artist-pages.css";

export default function ArtistsPage() {
  const { locale } = useLanguage();
  const [medium, setMedium] = useState("");
  // Filtering reads the whole archive, so a medium is never missed because of paging.
  const { artists, loading, error, hasMore, loadingMore, loadMore, retry } = useSearchableArchive(Boolean(medium));
  const media = useMemo(() => Array.from(new Set(artists.map((artist) => artist.practice?.trim()).filter((value): value is string => Boolean(value)))).sort((a, b) => a.localeCompare(b, locale === "ko" ? "ko" : "en")), [artists, locale]);
  const shown = useMemo(() => medium ? artists.filter((artist) => artist.practice?.trim() === medium) : artists, [artists, medium]);

  return <main><div className="page-wrap ap-index">
    <header className="ap-index-head">
      <div><h1>{tx(locale, "Artists", "아티스트")}</h1><p>{tx(locale, "Published portfolios from the U.A.U crew and artists connected to it.", "U.A.U 크루와 연결된 작가들의 공개 포트폴리오입니다.")}</p></div>
      {!loading && !error && <p className="ap-index-count" role="status">{locale === "ko" ? `${shown.length}명` : `${shown.length} artists`}</p>}
    </header>
    {media.length > 0 && <div className="artist-filter" role="group" aria-label={tx(locale, "Filter by medium", "매체로 거르기")}>
      <button type="button" aria-pressed={!medium} className={!medium ? "is-active" : ""} onClick={() => setMedium("")}>{tx(locale, "All", "전체")}</button>
      {media.map((option) => <button type="button" key={option} aria-pressed={medium === option} className={medium === option ? "is-active" : ""} onClick={() => setMedium(option)}>{option}</button>)}
    </div>}
    {loading && <p className="ap-index-status">{tx(locale, "Opening artists…", "아티스트를 불러오는 중…")}</p>}
    {error && <p className="ap-index-status" role="alert">{tx(locale, "Artists could not be loaded. Please try again.", "아티스트를 불러오지 못했습니다. 다시 시도해 주세요.")} <button className="text-link" type="button" onClick={retry}>{tx(locale, "Retry", "다시 시도")}</button></p>}
    {shown.length > 0 && <div className="artist-masonry">{shown.map((artist) => {
      const work = publicWorks(artist)[0];
      const image = work ? work.thumbnailImageUrl || work.displayImageUrl || work.imageUrl : "";
      const line = [artist.practice, artist.basedInCity].filter(Boolean).join(" · ");
      const founding = artist.foundingStatus === "founding" && artist.foundingNumber ? `No. ${String(artist.foundingNumber).padStart(3, "0")}` : "";
      return <Link href={`/artist/${artist.slug}`} className="artist-card" key={artist.slug}>
        {image && <img src={image} alt={work?.title || ""} loading="lazy" decoding="async" />}
        <span className="artist-card-name"><strong>{artist.artistName || artist.displayName}<UauSeal membership={artist.membership} size={14} locale={locale} /></strong>{founding && <small>{founding}</small>}</span>
        {line && <span className="artist-card-line">{line}</span>}
        {artist.activityMarks && <ActivityLine marks={artist.activityMarks} locale={locale} size={10} className="artist-card-activity" />}
      </Link>;
    })}</div>}
    {!loading && !error && shown.length === 0 && <div className="empty-state"><h3>{medium ? tx(locale, "No artists in this medium.", "이 매체의 아티스트가 없습니다.") : tx(locale, "No published artists yet.", "아직 공개된 아티스트가 없습니다.")}</h3><p>{tx(locale, "Published artist pages will appear here.", "작가가 페이지를 공개하면 이곳에서 볼 수 있습니다.")}</p>{!medium && <Link className="text-link" href="/portfolio-example">{tx(locale, "View a sample portfolio", "포트폴리오 예시 보기")}</Link>}</div>}
    {hasMore && <button className="button button-outline ap-index-more" onClick={() => void loadMore()} disabled={loadingMore}>{tx(locale, loadingMore ? "Loading…" : "Load more artists", loadingMore ? "불러오는 중…" : "아티스트 더 보기")}</button>}
  </div></main>;
}
