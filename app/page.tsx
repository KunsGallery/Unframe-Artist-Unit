import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageSection } from "./components";
import { HomeFeaturedWork } from "./components/home-live-works";
import { MemberSpotlight } from "./components/member-spotlight";
import { HomeDiscovery } from "./components/home-discovery";
import { HomeHeroActions } from "./components/home-hero-actions";
import { getServerLocale } from "./server-locale";
import { SiteCopy } from "./site-content";
import { tx } from "./i18n-shared";
import "./home.css";

export default function Home() {
  const locale = getServerLocale();
  return (
    <main className="home-catalogue">
      <section className="hero-shell page-wrap">
        <div className="hero-copy">
          <h1><SiteCopy contentKey="home.portfolio.title" fallback={tx(locale, "An artist crew by UNFRAME", "갤러리에서 시작한 아티스트 크루")} /></h1>
          <p className="hero-lede"><SiteCopy contentKey="home.portfolio.lede" fallback={tx(locale, "Discover artists working with UNFRAME, or publish a portfolio of your own work and exhibitions.", "UNFRAME과 함께하는 작가들을 만나보세요. 작가라면 작품과 이력을 정리해 나만의 포트폴리오를 공개할 수 있습니다.")} /></p>
          <HomeHeroActions locale={locale} />
        </div>
        <HomeFeaturedWork locale={locale} />
      </section>
      <div className="home-sections">
        <HomeDiscovery locale={locale} />
        <PageSection sectionId="member-spotlight"><MemberSpotlight locale={locale} /></PageSection>
        <PageSection sectionId="join">
          <section className="join-band page-wrap">
            <div><h2>{tx(locale, "Your work, one link", "작품과 이력을 링크 하나로")}</h2>
              <p>{tx(locale, "Publish your own portfolio and share it with galleries, curators and collectors.", "작품과 이력을 한 페이지에 정리해 갤러리, 큐레이터, 컬렉터에게 공유하세요.")}</p></div>
            <Link className="button button-join" href="/join#portfolio">{tx(locale, "Create a portfolio", "포트폴리오 만들기")} <ArrowUpRight size={16} /></Link>
          </section>
        </PageSection>
      </div>
    </main>
  );
}
