"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot, type DocumentData } from "firebase/firestore";
import { useLanguage } from "./i18n-provider";
import { db } from "./firebase-client";
import { sanitizeRichText } from "./rich-text";

export type SiteContentRecord = Record<string, string | boolean>;

export const defaultSiteContent: SiteContentRecord = {
  "home.portfolio.title.ko": "갤러리에서 시작한\n아티스트 크루",
  "home.portfolio.title.en": "An artist crew\nthat began in a gallery",
  "home.portfolio.lede.ko": "UNFRAME과 함께하는 작가들의 작업과 기록이 모이는 곳이에요. 작가라면 작품과 이력을 한 페이지에 정리해 공개할 수 있어요.",
  "home.portfolio.lede.en": "Works and records by artists working with UNFRAME, gathered in one place. If you are an artist, you can publish your work and CV on a single page.",
  "home.catalogue.title.ko": "작가와 작품을\n가까이에서.",
  "home.catalogue.title.en": "Meet the artists.\nSee their work.",
  "home.catalogue.primary.ko": "아티스트 둘러보기",
  "home.catalogue.primary.en": "Explore the artists",
  "home.catalogue.secondary.ko": "U.A.U 참여 안내",
  "home.catalogue.secondary.en": "Join U.A.U",
  "home.marquee.line1.ko": "UNFRAME ART UNION",
  "home.marquee.line1.en": "UNFRAME ART UNION",
  "home.marquee.line2.ko": "BREAK THE FRAME",
  "home.marquee.line2.en": "BREAK THE FRAME",
  "home.marquee.line3.ko": "작가 · 작품 · 전시",
  "home.marquee.line3.en": "ARTISTS · WORKS · EXHIBITIONS",
  "home.marquee.line4.ko": "UNFRAME ARTIST NETWORK",
  "home.marquee.line4.en": "UNFRAME ARTIST NETWORK",
  "home.marquee.speed": "normal",
  "home.marquee.direction": "left",
  "home.hero.line1.en": "A network",
  "home.hero.line1.ko": "관계가 계속되는",
  "home.hero.emphasis.en": "that stays",
  "home.hero.emphasis.ko": "아티스트",
  "home.hero.line3.en": "connected.",
  "home.hero.line3.ko": "네트워크.",
  "home.hero.lede.en": "An artist network by UNFRAME, sharing work and exhibition stories.",
  "home.hero.lede.ko": "UNFRAME이 만드는 아티스트 네트워크. 작가의 작업과 전시 이야기를 소개합니다.",
  "home.hero.subline.en": "A global artist network built around connection and continuity.",
  "home.hero.subline.ko": "연결과 지속을 중심으로 움직이는 글로벌 아티스트 네트워크.",
  "home.hero.primary.en": "Trace the connections",
  "home.hero.primary.ko": "연결 둘러보기",
  "home.hero.secondary.en": "Meet the artists",
  "home.hero.secondary.ko": "아티스트 만나기",
  "home.intro.title.en": "An artist network by UNFRAME.",
  "home.intro.title.ko": "UNFRAME과 함께하는 아티스트들.",
  "home.intro.body.en": "U.A.U brings together artists and people who work with art through exhibitions and projects.",
  "home.intro.body.ko": "U.A.U는 작가와 큐레이터, 갤러리가 전시와 프로젝트를 통해 만나는 네트워크입니다.",
  "home.intro.cta.en": "How we connect",
  "home.intro.cta.ko": "U.A.U가 연결되는 방식",
  "home.spatial.title.en": "Exhibitions and projects.",
  "home.spatial.title.ko": "전시와 프로젝트.",
  "home.spatial.body.en": "Explore the exhibitions and projects made with U.A.U.",
  "home.spatial.body.ko": "U.A.U와 함께한 전시와 프로젝트를 기록합니다.",
  "home.radar.title.en": "A signal worth following.",
  "home.radar.title.ko": "눈여겨볼 소식.",
  "home.radar.cta.en": "Enter Radar",
  "home.radar.cta.ko": "Radar 들어가기",
  "home.faq.title.en": "Frequently asked.",
  "home.faq.title.ko": "자주 묻는 질문.",
  "home.faq.intro.en": "Find answers about joining and using U.A.U.",
  "home.faq.intro.ko": "U.A.U 참여와 이용에 관해 자주 묻는 질문을 모았습니다.",
  "home.faq.ctaTitle.en": "Still looking for an answer?",
  "home.faq.ctaTitle.ko": "아직 답을 찾지 못했나요?",
  "home.faq.ctaCopy.en": "Find out how to contact and take part in U.A.U.",
  "home.faq.ctaCopy.ko": "참여 방법을 살펴보거나 U.A.U에 문의해 주세요.",
  "home.faq.ctaLink.en": "How to take part",
  "home.faq.ctaLink.ko": "참여 방법 보기",
  "home.join.title.en": "Meet, share,",
  "home.join.title.ko": "작업을 나누고,",
  "home.join.subtitle.en": "and work together.",
  "home.join.subtitle.ko": "함께할 사람을 만나세요.",
  "home.join.cta.en": "How to take part",
  "home.join.cta.ko": "참여 방법 보기",
  "home.section.radar": true,
  "home.section.connection": true,
  "home.section.recap": true,
  "home.section.selection": true,
  "home.section.artists": true,
  "home.section.works": true,
  "home.section.journal": true,
  "home.section.faq": true,
  "home.section.join": true,
};

const SiteContentContext = createContext<{ content: SiteContentRecord; loading: boolean }>({ content: defaultSiteContent, loading: true });

export function normalizeSiteContent(data?: DocumentData): SiteContentRecord {
  return Object.entries(defaultSiteContent).reduce<SiteContentRecord>((result, [key, fallback]) => {
    const value = data?.[key];
    result[key] = typeof value === typeof fallback ? value as string | boolean : fallback;
    return result;
  }, { ...defaultSiteContent });
}

export function SiteContentProvider({ children }: { children: React.ReactNode }) {
  const [content, setContent] = useState(defaultSiteContent);
  const [previewContent, setPreviewContent] = useState<SiteContentRecord | null>(null);
  const [loading, setLoading] = useState(Boolean(db));

  useEffect(() => {
    if (!db) {
      setLoading(false);
      return;
    }
    return onSnapshot(doc(db, "site_content", "home"), (snapshot) => {
      setContent(normalizeSiteContent(snapshot.data()));
      setLoading(false);
    }, () => setLoading(false));
  }, []);

  useEffect(() => {
    const handlePreviewMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent || window.parent === window || new URLSearchParams(window.location.search).get("uauSitePreview") !== "1") return;
      if (event.data?.type === "uau-site-preview-content") setPreviewContent(normalizeSiteContent(event.data.content));
      if (event.data?.type === "uau-site-preview-content-clear") setPreviewContent(null);
    };
    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);

  useEffect(() => {
    const active = previewContent ?? content;
    const sectionNames = ["radar", "connection", "recap", "selection", "artists", "works", "journal", "faq", "join"];
    sectionNames.forEach((name) => {
      document.documentElement.toggleAttribute(`data-hide-home-${name}`, active[`home.section.${name}`] === false);
    });
    return () => sectionNames.forEach((name) => document.documentElement.removeAttribute(`data-hide-home-${name}`));
  }, [content, previewContent]);

  const value = useMemo(() => ({ content: previewContent ?? content, loading }), [content, loading, previewContent]);
  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>;
}

export function useSiteContent() {
  return useContext(SiteContentContext);
}

export function SiteCopy({ contentKey, fallback, className }: { contentKey: string; fallback: string; className?: string }) {
  const { locale } = useLanguage();
  const { content } = useSiteContent();
  const value = content[`${contentKey}.${locale}`] ?? fallback;
  return <span className={className} data-uau-editable="true" data-uau-edit-scope="siteContent" data-uau-edit-key={contentKey} data-uau-edit-language={locale} dangerouslySetInnerHTML={{ __html: sanitizeRichText(String(value)) }} />;
}

export function SiteSection({ contentKey, children }: { contentKey: string; children: React.ReactNode }) {
  const { content } = useSiteContent();
  return content[contentKey] === false ? null : <>{children}</>;
}
