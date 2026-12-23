"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "../../i18n-provider";
import { tx } from "../../i18n-shared";
import { db } from "../../firebase-client";
import { applicationsAccepting, spotFor, workSize, type FairDesk, type PublicExhibitor } from "../../fair-desk/model";
import { BoothMap, boothKey, type BoothLabel } from "../../fair-desk/booth-map";
import { fairStore } from "../../fair-desk/store";
import type { T } from "../../fair-desk/labels";

export function FairPublic({ fairId }: { fairId: string }) {
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const [desk, setDesk] = useState<FairDesk | null>();
  const [exhibitors, setExhibitors] = useState<PublicExhibitor[]>([]);
  const [highlight, setHighlight] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { setHighlight(new URLSearchParams(window.location.search).get("booth") || ""); }, []);
  useEffect(() => {
    if (!db) { setDesk(null); return; }
    const store = fairStore(db);
    store.desk(fairId).then(async found => {
      setDesk(found);
      if (found?.exhibitorsPublished) setExhibitors(await store.exhibitors(fairId).catch(() => []));
    }).catch(() => setDesk(null));
  }, [fairId]);

  if (desk === undefined) return <main className="page-wrap inner-page support-layout support-public"><p>{t("불러오는 중…", "Loading…")}</p></main>;
  if (desk === null) return <main className="page-wrap inner-page support-layout support-public"><h1>{t("공개된 페어가 아니에요.", "This fair page isn't public.")}</h1><p>{t("주소를 확인하거나 페어 운영위원회에 문의해 주세요.", "Check the address or ask the fair committee.")}</p></main>;

  const title = locale === "ko" ? desk.title.ko || desk.title.en : desk.title.en || desk.title.ko;
  const notice = locale === "ko" ? desk.notice.ko || desk.notice.en : desk.notice.en || desk.notice.ko;
  const accepting = applicationsAccepting(desk);
  const name = (ko: string, en: string) => locale === "ko" ? (ko && en && ko !== en ? `${ko} ${en}` : ko || en) : en || ko;
  return <main className="page-wrap inner-page support-layout support-public">
    <header className="public-record-heading uau-intro">
      <p>{t("아트페어", "Art fair")}</p>
      <h1>{title}</h1>
      <p>{[desk.city, desk.venue, desk.startDate && `${desk.startDate}${desk.endDate ? ` – ${desk.endDate}` : ""}`].filter(Boolean).join(" · ")}</p>
    </header>

    {exhibitors.length > 0 && <section className="support-block">
      <h2>{t(`참가 갤러리 ${exhibitors.length}곳`, `${exhibitors.length} exhibitors`)}</h2>
      <nav className="fair-index" aria-label={t("참가 갤러리", "Exhibitors")}>{exhibitors.map(item => <a key={item.id} href={`#booth-${item.id}`}>{item.boothNumber ? `${item.boothNumber} ` : ""}{name(item.gallery.nameKo, item.gallery.nameEn)}</a>)}</nav>
    </section>}
    {exhibitors.length > 0 && desk.booths.length > 0 && <FairMap desk={desk} exhibitors={exhibitors} highlight={highlight} setHighlight={setHighlight} search={search} setSearch={setSearch} t={t} name={name} />}
    {exhibitors.map(item => <section key={item.id} id={`booth-${item.id}`} className="fair-exhibitor">
      <header>
        {item.boothNumber && <span className="fair-booth-badge">{t("부스", "Booth")} {item.boothNumber}</span>}
        <h2>{name(item.gallery.nameKo, item.gallery.nameEn)}</h2>
        <span className="support-metadata">{[item.gallery.city, item.artists.map(artist => name(artist.nameKo, artist.nameEn)).join(", ")].filter(Boolean).join(" · ")}</span>
        {item.gallery.website && /^https?:\/\//.test(item.gallery.website) && <a className="text-link" href={item.gallery.website} target="_blank" rel="noreferrer">{t("웹사이트", "Website")}</a>}
      </header>
      <div className="fair-works">{item.works.map(work => {
        const artist = item.artists.find(entry => entry.id === work.artistId);
        return <figure key={work.id} className="fair-work">
          {work.imageUrl && <img src={work.imageUrl} alt={`${artist ? name(artist.nameKo, artist.nameEn) : ""}, ${locale === "ko" ? work.titleKo : work.titleEn}`} loading="lazy" />}
          <figcaption>
            <strong>{artist ? (artist.profileSlug ? <Link href={`/${artist.profileSlug}`}>{name(artist.nameKo, artist.nameEn)}</Link> : name(artist.nameKo, artist.nameEn)) : ""}</strong>
            <span><em>{locale === "ko" ? work.titleKo || work.titleEn : work.titleEn || work.titleKo}</em>{work.year && `, ${work.year}`}</span>
            <span>{locale === "ko" ? work.mediumKo || work.mediumEn : work.mediumEn || work.mediumKo}</span>
            <span>{workSize(work)}</span>
            {work.status === "available" && <span className="fair-price">{work.priceLabel}</span>}
            {work.status === "inquiry" && <span className="fair-price">{t("가격 문의", "Price on request")}</span>}
            {work.status === "sold" && <span className="fair-price">{t("판매 완료", "Sold")}</span>}
          </figcaption>
        </figure>;
      })}</div>
    </section>)}

    {(accepting || exhibitors.length === 0) && <section className="support-block">
      <h2>{t("참가 갤러리 모집", "Call for galleries")}</h2>
      <p className="support-metadata">{accepting ? t(`신청 마감 ${desk.applyCloses} (한국 시간 자정까지)`, `Applications close ${desk.applyCloses}, midnight KST`) : t("지금은 참가 신청을 받지 않아요.", "Applications are closed.")}</p>
      {notice && <p className="fair-notice">{notice}</p>}
      {desk.boothTypes.length > 0 && <div className="fair-table-wrap"><table className="fair-table" style={{ minWidth: 0 }}>
        <thead><tr><th>{t("부스", "Booth")}</th><th>{t("규격", "Size")}</th><th>{t("참가비", "Fee")}</th></tr></thead>
        <tbody>{desk.boothTypes.map(type => <tr key={type.id}><td>{type.name}</td><td>{type.size}</td><td>{type.fee}</td></tr>)}</tbody>
      </table></div>}
      {desk.rulesUrl && <a className="text-link" href={desk.rulesUrl} target="_blank" rel="noreferrer">{t("참가 규정 보기", "Exhibitor rules")}</a>}
      {accepting && <Link className="button button-blue" href={`/fairs/${desk.id}/booth`}>{t("참가 신청하기", "Apply for a booth")}</Link>}
      {desk.contactEmail && <p className="support-metadata">{t("문의", "Contact")} <a className="text-link" href={`mailto:${desk.contactEmail}`}>{desk.contactEmail}</a></p>}
    </section>}
    <p className="support-metadata">{t("이 페이지는 U.A.U 페어 데스크로 운영돼요.", "This page runs on U.A.U Fair Desk.")}</p>
  </main>;
}

function FairMap({ desk, exhibitors, highlight, setHighlight, search, setSearch, t, name }: { desk: FairDesk; exhibitors: PublicExhibitor[]; highlight: string; setHighlight: (value: string) => void; search: string; setSearch: (value: string) => void; t: T; name: (ko: string, en: string) => string }) {
  const labels: Record<string, BoothLabel> = Object.fromEntries(exhibitors.filter(item => item.boothNumber).map(item => [boothKey(item.boothNumber), { title: name(item.gallery.nameKo, item.gallery.nameEn) }]));
  const query = search.trim().toLowerCase();
  const matches = query ? exhibitors.filter(item => [item.gallery.nameKo, item.gallery.nameEn, item.boothNumber, ...item.artists.flatMap(artist => [artist.nameKo, artist.nameEn])].some(value => value.toLowerCase().includes(query))) : [];
  const matchKeys = new Set(matches.map(item => boothKey(item.boothNumber)));
  const selected = exhibitors.find(item => highlight && boothKey(item.boothNumber) === boothKey(highlight));
  return <section className="support-block">
    <h2>{t("부스 배치도", "Floor plan")}</h2>
    <label>{t("갤러리나 작가 이름으로 찾기", "Find a gallery or artist")}<input value={search} onChange={e => setSearch(e.target.value)} placeholder={t("예: 언프레임, 강로사", "e.g. UNFRAME")} /></label>
    {query && <p className="support-metadata">{matches.length ? matches.map(item => `${item.boothNumber} ${name(item.gallery.nameKo, item.gallery.nameEn)}`).join(" · ") : t("찾는 이름이 없어요.", "No match.")}</p>}
    <BoothMap plan={desk.floorPlan} booths={desk.booths} labels={labels} highlight={highlight}
      dim={query ? spot => !matchKeys.has(boothKey(spot.number)) : undefined}
      onSelect={spot => setHighlight(spot.number)} ariaLabel={t("부스 배치도. 부스를 누르면 갤러리 정보가 보여요.", "Floor plan. Tap a booth to see the gallery.")} />
    {selected ? <div className="fair-map-panel">
      <p><span className="fair-booth-badge">{t("부스", "Booth")} {selected.boothNumber}</span> <strong>{name(selected.gallery.nameKo, selected.gallery.nameEn)}</strong></p>
      <p className="support-metadata">{selected.artists.map(artist => name(artist.nameKo, artist.nameEn)).join(", ")}</p>
      <a className="text-link" href={`#booth-${selected.id}`}>{t("이 부스 작품 보기", "See this booth's works")}</a>
    </div> : highlight && !spotFor(desk, highlight) ? null : highlight ? <p className="support-metadata">{t(`${highlight} 부스`, `Booth ${highlight}`)}</p> : null}
  </section>;
}
