"use client";

import { useState } from "react";
import { tx, type Locale } from "../i18n-shared";

export function PortfolioShare({ slug, locale }: { slug: string; locale: Locale }) {
  const [status, setStatus] = useState<"copied" | "failed" | null>(null);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(`/artist/${encodeURIComponent(slug)}`, window.location.origin).href);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return <div className="uau-share-row">
    <button type="button" className="button button-outline" onClick={() => void copyLink()}>{tx(locale, "Copy portfolio link", "포트폴리오 링크 복사")}</button>
    <span role="status">{status === "copied" ? tx(locale, "Link copied.", "링크를 복사했습니다.") : status === "failed" ? tx(locale, "Open the page and copy its address.", "공개 페이지를 열어 주소를 복사해 주세요.") : ""}</span>
  </div>;
}
