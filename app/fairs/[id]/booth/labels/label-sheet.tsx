"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useAuth } from "../../../../auth-provider";
import { useLanguage } from "../../../../i18n-provider";
import { tx } from "../../../../i18n-shared";
import { db } from "../../../../firebase-client";
import { formatPrice, workKey, workSize, type FairApplication } from "../../../../fair-desk/model";
import { fairStore } from "../../../../fair-desk/store";
import type { T } from "../../../../fair-desk/labels";

export function LabelSheet({ fairId }: { fairId: string }) {
  const { user, loading } = useAuth();
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const [app, setApp] = useState<FairApplication | null>();
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [bilingual, setBilingual] = useState(true);
  useEffect(() => {
    if (!user || !db) return;
    void fairStore(db).myApplication(fairId, user.uid).then(setApp).catch(() => setApp(null));
  }, [user, fairId]);
  useEffect(() => {
    if (!app) return;
    const origin = window.location.origin;
    void Promise.all(app.works.map(async work => [work.id, await QRCode.toDataURL(`${origin}/fairs/${fairId}/w/${workKey(app.uid, work.id)}`, { margin: 0, width: 240, errorCorrectionLevel: "M" })] as const))
      .then(list => setCodes(Object.fromEntries(list)));
  }, [app, fairId]);

  if (loading || (user && app === undefined)) return <main className="page-wrap inner-page"><p>{t("불러오는 중…", "Loading…")}</p></main>;
  if (!user || !app || app.status !== "confirmed") return <main className="page-wrap inner-page support-layout"><p>{t("참가 확정된 갤러리 계정으로 로그인하면 라벨을 인쇄할 수 있어요.", "Sign in with a confirmed gallery account to print labels.")}</p><Link className="text-link" href={`/fairs/${fairId}/booth`}>{t("부스 페이지로", "Back to booth page")}</Link></main>;
  return <main className="page-wrap inner-page support-layout fair-print-page">
    <div className="no-print support-actions">
      <Link className="text-link" href={`/fairs/${fairId}/booth`}>{t("← 부스 페이지", "← Booth page")}</Link>
      <label><span><input type="checkbox" checked={bilingual} onChange={e => setBilingual(e.target.checked)} /> {t("국문·영문 함께", "Korean and English")}</span></label>
      <button type="button" className="button button-blue" onClick={() => window.print()}>{t("인쇄하기 (A4)", "Print (A4)")}</button>
    </div>
    <p className="no-print support-metadata">{t("한 장에 라벨 10개가 들어가요. 점선을 따라 잘라 작품 옆에 붙여 주세요. QR은 출품작 페이지가 공개된 뒤에 열려요.", "Ten labels fit on a page. Cut along the dotted lines. The QR pages open once the exhibitor page is published.")}</p>
    <div className="fair-labels">{app.works.map(work => {
      const artist = app.artists.find(item => item.id === work.artistId);
      const price = work.priceDisplay === "price" ? formatPrice(work) : work.priceDisplay === "sold" ? t("판매 완료", "Sold") : work.priceDisplay === "inquiry" ? t("가격 문의", "Price on request") : "";
      return <div key={work.id} className="fair-label">
        {codes[work.id] ? <img src={codes[work.id]} alt="" /> : <span />}
        <div>
          <strong>{bilingual ? [artist?.nameKo, artist?.nameEn].filter(Boolean).join(" ") : artist?.nameKo || artist?.nameEn}</strong>
          <div><em>{work.titleKo || work.titleEn}</em>{bilingual && work.titleEn && work.titleKo && <> / <em>{work.titleEn}</em></>}{work.year && `, ${work.year}`}</div>
          <div>{bilingual ? [work.mediumKo, work.mediumEn].filter(Boolean).join(" / ") : work.mediumKo || work.mediumEn}</div>
          <div>{workSize(work)}</div>
          {price && <div className="fair-label-price">{price}</div>}
          <div className="fair-label-booth">{app.gallery.nameEn || app.gallery.nameKo}{app.boothNumber && ` · Booth ${app.boothNumber}`}</div>
        </div>
      </div>;
    })}</div>
  </main>;
}
