"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "../../../../i18n-provider";
import { tx } from "../../../../i18n-shared";
import { db } from "../../../../firebase-client";
import { inquiryProblems, parseWorkKey, spotFor, workSize, type FairDesk, type PublicExhibitor } from "../../../../fair-desk/model";
import { fairStore } from "../../../../fair-desk/store";
import { BoothMap } from "../../../../fair-desk/booth-map";
import { problemMessages, type T } from "../../../../fair-desk/labels";
import { inquiryNote } from "../../../../fair-desk/privacy";

export function WorkCard({ fairId, workKeyParam }: { fairId: string; workKeyParam: string }) {
  const { locale } = useLanguage();
  const t: T = (ko, en) => tx(locale, en, ko);
  const parsed = parseWorkKey(workKeyParam);
  const [desk, setDesk] = useState<FairDesk | null>();
  const [booth, setBooth] = useState<PublicExhibitor | null>();
  useEffect(() => {
    if (!db || !parsed) { setDesk(null); return; }
    const store = fairStore(db);
    void store.desk(fairId).then(async found => {
      setDesk(found);
      setBooth(found?.exhibitorsPublished ? await store.exhibitor(fairId, parsed.uid).catch(() => null) : null);
    }).catch(() => setDesk(null));
  }, [fairId, parsed?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const work = booth?.works.find(item => item.id === parsed?.workId);
  if (desk === undefined || (desk && booth === undefined)) return <main className="page-wrap inner-page"><p>{t("불러오는 중…", "Loading…")}</p></main>;
  if (!desk || !booth || !work) return <main className="page-wrap inner-page support-layout support-public">
    <h1>{t("아직 공개되지 않은 작품이에요.", "This work isn't public yet.")}</h1>
    <p>{t("페어 출품작 페이지가 공개되면 이 QR에서 작품 정보를 볼 수 있어요.", "This QR code opens the work once the fair's exhibitor page is published.")}</p>
    {desk && <Link className="text-link" href={`/fairs/${fairId}`}>{desk.title.ko || desk.title.en}</Link>}
  </main>;

  const artist = booth.artists.find(item => item.id === work.artistId);
  const name = (ko = "", en = "") => locale === "ko" ? (ko && en && ko !== en ? `${ko} ${en}` : ko || en) : en || ko;
  const spot = spotFor(desk, booth.boothNumber);
  return <main className="page-wrap inner-page support-layout support-public">
    <Link className="text-link" href={`/fairs/${fairId}?booth=${encodeURIComponent(booth.boothNumber)}`}>{desk.title.ko || desk.title.en}</Link>
    <figure className="fair-work" style={{ maxWidth: 560 }}>
      {work.imageUrl && <img src={work.imageUrl} alt="" />}
      <figcaption>
        <strong>{artist ? (artist.profileSlug ? <Link href={`/${artist.profileSlug}`}>{name(artist.nameKo, artist.nameEn)}</Link> : name(artist.nameKo, artist.nameEn)) : ""}</strong>
        <span><em>{locale === "ko" ? work.titleKo || work.titleEn : work.titleEn || work.titleKo}</em>{work.year && `, ${work.year}`}</span>
        <span>{locale === "ko" ? work.mediumKo || work.mediumEn : work.mediumEn || work.mediumKo}</span>
        <span>{workSize(work)}</span>
        {work.status === "available" && <span className="fair-price">{work.priceLabel}</span>}
        {work.status === "inquiry" && <span className="fair-price">{t("가격 문의", "Price on request")}</span>}
        {work.status === "sold" && <span className="fair-price">{t("판매 완료", "Sold")}</span>}
      </figcaption>
    </figure>
    <section className="support-block">
      <p>{name(booth.gallery.nameKo, booth.gallery.nameEn)}{booth.boothNumber && ` · ${t("부스", "Booth")} ${booth.boothNumber}`}</p>
      {spot && <BoothMap plan={desk.floorPlan} booths={desk.booths} highlight={booth.boothNumber} dim={item => item.id !== spot.id} ariaLabel={t("이 작품이 있는 부스", "Booth with this work")} />}
    </section>
    {work.status !== "sold" && <InquiryForm fairId={fairId} galleryUid={booth.id} workId={work.id} workTitle={work.titleEn || work.titleKo} t={t} />}
  </main>;
}

function InquiryForm({ fairId, galleryUid, workId, workTitle, t }: { fairId: string; galleryUid: string; workId: string; workTitle: string; t: T }) {
  const [name, setName] = useState(""), [contact, setContact] = useState(""), [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false), [errors, setErrors] = useState<string[]>([]), [sent, setSent] = useState(false);
  const [honeypot, setHoneypot] = useState(""), [openedAt] = useState(() => Date.now());
  if (sent) return <section className="support-block"><p role="status">{t("문의를 보냈어요. 갤러리에서 남겨 주신 연락처로 답할 거예요.", "Sent. The gallery will reply to the contact you left.")}</p></section>;
  return <form className="support-block" onSubmit={async event => {
    event.preventDefault();
    if (!db || busy) return;
    const input = { name: name.trim(), contact: contact.trim(), message: message.trim() };
    const problems = inquiryProblems(input);
    if (problems.length) { setErrors(problemMessages(problems, t)); return; }
    setBusy(true); setErrors([]);
    if (honeypot || Date.now() - openedAt < 3000) { setSent(true); return; }
    try {
      const result = await fairStore(db).sendInquiry({ fairId, galleryUid, workId, workTitle: workTitle.slice(0, 160), ...input });
      if (result === "sent") setSent(true);
      else setErrors([result === "duplicate" ? t("이 연락처로 이 작품 문의를 이미 보냈거나, 지금은 이 부스로 문의를 보낼 수 없어요. 부스에서 직접 물어봐 주세요.", "You may have already asked about this work from this contact, or this booth can't take messages now. Please ask at the booth.") : t("오늘은 이 부스로 문의가 많이 와서 더 받을 수 없어요. 부스에서 직접 물어봐 주세요.", "This booth has reached today's inquiry limit. Please ask at the booth.")]);
    }
    catch { setErrors([t("보내지 못했어요. 잠시 뒤 다시 해 주세요.", "Couldn't send. Please try again.")]); }
    finally { setBusy(false); }
  }}>
    <h2>{t("이 작품 문의하기", "Ask about this work")}</h2>
    <label>{t("이름", "Name")}<input value={name} maxLength={60} onChange={e => setName(e.target.value)} required /></label>
    <label aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>Website<input tabIndex={-1} autoComplete="off" value={honeypot} onChange={e => setHoneypot(e.target.value)} /></label>
    <label>{t("연락처 (이메일이나 전화)", "Email or phone")}<input value={contact} maxLength={120} onChange={e => setContact(e.target.value)} required /></label>
    <label>{t("문의 내용", "Message")}<textarea rows={4} value={message} maxLength={1000} onChange={e => setMessage(e.target.value)} required /></label>
    <p className="support-metadata">{inquiryNote(t)}</p>
    {errors.map(item => <p key={item} role="alert">{item}</p>)}
    <button className="button button-blue" type="submit" disabled={busy}>{busy ? t("보내는 중…", "Sending…") : t("갤러리에 문의 보내기", "Send to the gallery")}</button>
  </form>;
}
