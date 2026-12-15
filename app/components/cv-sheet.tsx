"use client";

import { useEffect, useState } from "react";
import { buildCvDocument, cvFonts, cvFooterText, cvNameParts, resolveCvSettings, type CvEntry, type CvSettings } from "../artist/cv-document";

// The A4 CV itself, laid out like the Kün's Gallery form. Used for the on-screen
// preview and for printing (the page's print styles hide everything else).
export function CvSheet({ entries, settings, paid }: { entries: CvEntry[]; settings: CvSettings; paid: boolean }) {
  const resolved = resolveCvSettings(settings, paid);
  const font = cvFonts.find((item) => item.id === resolved.font) || cvFonts[0];
  const name = cvNameParts(settings);
  const { sections } = buildCvDocument(entries, { language: resolved.language });
  const hasName = Boolean(name.ko || name.en);
  // Chrome/Edge (CSSMarginRule) can repeat the footer in every page's bottom margin.
  const [marginBoxes, setMarginBoxes] = useState(false);
  useEffect(() => setMarginBoxes(typeof window !== "undefined" && "CSSMarginRule" in window), []);
  const pageFooter = marginBoxes && !resolved.hideFooter;
  return <article className="cv-sheet" style={{ fontFamily: font.family }} aria-label="CV" data-page-footer={pageFooter ? "" : undefined}>
    {pageFooter && <style>{`@media print { @page { @bottom-center { content: ${JSON.stringify(cvFooterText)}; font-family: Arial, sans-serif; font-size: 8pt; color: #111; } } }`}</style>}
    <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${font.googleFamily}&display=swap`} />
    <header className="cv-sheet-name">
      <h1>{name.ko}{name.ko && name.en && <span className="cv-sheet-bar"> | </span>}{name.en}{!hasName && <span className="cv-sheet-placeholder">Name</span>}</h1>
      {name.birth && <small className="cv-sheet-birth">{name.birth}</small>}
      {/* Identity verification mark goes here once a provider is chosen. */}
      <span className="cv-sheet-verified" aria-hidden="true" />
    </header>
    {sections.map((section) => <section className="cv-sheet-section" key={section.category}>
      <h2>{section.heading.ko} <span>|</span> {section.heading.en}</h2>
      <div className={section.yearColumn ? "cv-sheet-rows" : "cv-sheet-rows cv-sheet-rows-plain"}>
        {section.years.map((group) => group.lines.map((line, index) => <p key={line.id}>
          {section.yearColumn && <span className="cv-sheet-year">{index === 0 ? group.year : ""}</span>}
          <span className="cv-sheet-line">{line.text}{line.confirmed && <span className="cv-sheet-confirmed" title="Confirmed by the gallery">✓</span>}</span>
        </p>))}
      </div>
    </section>)}
    {!sections.length && <p className="cv-sheet-empty">Add records to see your CV here.</p>}
    {!resolved.hideFooter && <footer className="cv-sheet-footer">{cvFooterText.replace(" | https://unframe.kr", " | ")}<a href="https://unframe.kr">https://unframe.kr</a></footer>}
  </article>;
}
