"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { usePublicArchive } from "../public-archive";
import { tx, type Locale } from "../i18n-shared";

export function HomeHeroActions({ locale }: { locale: Locale }) {
  const { artists, loading, error } = usePublicArchive();
  const archiveEmpty = Boolean(error) || (!loading && artists.length === 0);

  return <div className="hero-actions">
    {archiveEmpty
      ? <Link className="button button-blue" href="/portfolio-example">{tx(locale, "View a sample portfolio", "포트폴리오 예시 보기")} <ArrowUpRight size={16} /></Link>
      : <Link className="button button-blue" href="/artists">{tx(locale, "Browse artists", "작가 둘러보기")} <ArrowUpRight size={16} /></Link>}
  </div>;
}
