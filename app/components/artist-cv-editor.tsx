"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ArtistSiteExhibition } from "../profile";
import { tx } from "../i18n-shared";

// CV records are edited on the CV page (/dashboard/cv). The portfolio editor
// keeps a summary and the older free-form note; the records pass through
// untouched when the portfolio is saved.
export function ArtistCvEditor({ entries, legacyText, locale, onLegacyTextChange }: {
  entries: ArtistSiteExhibition[];
  legacyText: string;
  locale: "en" | "ko";
  onEntriesChange?: (entries: ArtistSiteExhibition[]) => void;
  onLegacyTextChange: (value: string) => void;
}) {
  return <section className="artist-cv-editor" aria-labelledby="artist-cv-editor-title">
    <div className="artist-cv-editor-heading"><div><span>{tx(locale, "A CLEAR RECORD FOR EVERY READER", "작가와 작품을 찾는 사람 모두를 위한 기록")}</span><h2 id="artist-cv-editor-title">{tx(locale, "Artist CV", "작가 이력")}</h2><p>{entries.length ? tx(locale, `${entries.length} record(s). Education, exhibitions, art fairs, awards and residencies are written on the CV page, which also prints an A4 CV.`, `이력 ${entries.length}개. 학력·전시·아트페어·수상·레지던시는 CV 페이지에서 입력하고, A4 CV로 출력할 수 있어요.`) : tx(locale, "Write your education, exhibitions, art fairs, awards and residencies on the CV page. Exhibitions also appear on your artist page.", "학력·전시·아트페어·수상·레지던시는 CV 페이지에서 입력해요. 전시 기록은 작가 페이지에도 보여요.")}</p></div><Link className="button button-outline" href="/dashboard/cv">{tx(locale, "Open the CV page", "CV 페이지 열기")} <ArrowUpRight size={15} /></Link></div>
    {legacyText.trim() && <details className="artist-cv-legacy"><summary>{tx(locale, "Previous free-form CV notes (kept safely)", "기존 자유형 CV 메모 (보존됨)")}</summary><p>{tx(locale, "On the CV page you can turn this note into records with “Use my earlier CV note”.", "CV 페이지의 ‘예전에 적어 둔 CV 메모 쓰기’로 이 메모를 항목으로 바꿀 수 있어요.")}</p><textarea value={legacyText} onChange={(event) => onLegacyTextChange(event.target.value)} rows={5} aria-label={tx(locale, "Previous free-form CV notes", "기존 자유형 CV 메모")} /></details>}
  </section>;
}
