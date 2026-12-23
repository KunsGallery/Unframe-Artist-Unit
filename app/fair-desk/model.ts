// Fair desk: a small art fair committee recruits galleries, confirms them,
// collects each booth's artists and works (Korean and English) and publishes
// an exhibitor page. Money never passes through U.A.U: the committee takes
// booth fees to its own account and only ticks "paid" here.
// Plain data and pure helpers, safe on the server and in tests.

export type Bilingual = { ko: string; en: string };

export type BoothType = { id: string; name: string; size: string; fee: string };

export type FairDesk = {
  id: string;
  ownerUid: string;
  /** Lower-case sign-in emails of other committee members. */
  staffEmails: string[];
  title: Bilingual;
  city: string;
  venue: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  applyCloses: string; // YYYY-MM-DD, last day to apply
  notice: Bilingual;
  boothTypes: BoothType[];
  contactEmail: string;
  rulesUrl: string;
  /** Recruiting page is public. */
  published: boolean;
  /** Galleries can apply. */
  applicationsOpen: boolean;
  /** Exhibitor page is public. */
  exhibitorsPublished: boolean;
};

export const applicationStatuses = ["received", "reviewing", "confirmed", "waitlisted", "declined", "withdrawn"] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];
export const paymentStatuses = ["unpaid", "paid", "refunded"] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];
export const exhibitStatuses = ["none", "draft", "submitted", "revision"] as const;
export type ExhibitStatus = (typeof exhibitStatuses)[number];
export const priceDisplays = ["price", "inquiry", "sold", "hidden"] as const;
export type PriceDisplay = (typeof priceDisplays)[number];
export const currencies = ["KRW", "USD", "JPY", "EUR"] as const;

export type GalleryInfo = {
  nameKo: string; nameEn: string; city: string; address: string;
  website: string; instagram: string;
  contactName: string; contactEmail: string; contactPhone: string;
};

export type FairArtist = { id: string; nameKo: string; nameEn: string; profileSlug: string };

export type FairWork = {
  id: string; artistId: string;
  titleKo: string; titleEn: string; year: string;
  mediumKo: string; mediumEn: string;
  height: string; width: string; depth: string; unit: "cm" | "mm";
  imageUrl: string;
  priceDisplay: PriceDisplay; price: string; currency: (typeof currencies)[number];
};

export type FairApplication = {
  id: string; // applicant uid, also the document id
  fairId: string;
  uid: string;
  gallery: GalleryInfo;
  boothTypeId: string;
  history: string;
  message: string;
  status: ApplicationStatus;
  paymentStatus: PaymentStatus;
  boothNumber: string;
  exhibitStatus: ExhibitStatus;
  revisionNote: string;
  artists: FairArtist[];
  works: FairWork[];
};

export const fairLimits = {
  staff: 5, boothTypes: 8, artists: 30, works: 60,
  short: 80, notice: 4000, history: 1200, message: 800, revisionNote: 600,
} as const;

export const emptyGallery: GalleryInfo = { nameKo: "", nameEn: "", city: "", address: "", website: "", instagram: "", contactName: "", contactEmail: "", contactPhone: "" };

export function emptyDesk(id: string, ownerUid: string): FairDesk {
  return {
    id, ownerUid, staffEmails: [], title: { ko: "", en: "" }, city: "", venue: "",
    startDate: "", endDate: "", applyCloses: "", notice: { ko: "", en: "" },
    boothTypes: [{ id: "a", name: "A", size: "", fee: "" }], contactEmail: "", rulesUrl: "",
    published: false, applicationsOpen: false, exhibitorsPublished: false,
  };
}

export function newApplication(fairId: string, uid: string, gallery: GalleryInfo = emptyGallery): FairApplication {
  return {
    id: uid, fairId, uid, gallery: { ...gallery }, boothTypeId: "", history: "", message: "",
    status: "received", paymentStatus: "unpaid", boothNumber: "", exhibitStatus: "none", revisionNote: "",
    artists: [], works: [],
  };
}

/** Fair address: lower-case letters, digits and hyphens, 3 to 40 characters. */
export function fairIdFrom(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}
export const validFairId = (id: string) => /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(id);

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function cleanEmails(text: string) {
  return Array.from(new Set(text.split(/[\s,;]+/).map(item => item.trim().toLowerCase()).filter(isEmail))).slice(0, fairLimits.staff);
}

/** Problems that stop a desk from being saved, as message keys. */
export function deskProblems(desk: FairDesk): string[] {
  const problems: string[] = [];
  if (!validFairId(desk.id)) problems.push("id");
  if (!desk.title.ko.trim() && !desk.title.en.trim()) problems.push("title");
  for (const value of [desk.startDate, desk.endDate, desk.applyCloses]) if (value && !isDate(value)) problems.push("dates");
  if (desk.startDate && desk.endDate && desk.endDate < desk.startDate) problems.push("dates");
  if (desk.applicationsOpen && !desk.applyCloses) problems.push("closes");
  if (desk.contactEmail && !isEmail(desk.contactEmail)) problems.push("email");
  if (!desk.boothTypes.length || desk.boothTypes.length > fairLimits.boothTypes) problems.push("booths");
  if (desk.boothTypes.some(type => !type.id || !type.name.trim())) problems.push("booths");
  if (desk.rulesUrl && !/^https:\/\//.test(desk.rulesUrl)) problems.push("rules");
  if (desk.notice.ko.length > fairLimits.notice || desk.notice.en.length > fairLimits.notice) problems.push("notice");
  return Array.from(new Set(problems));
}

/** Applications close at the end of the last day, Korea time. */
export function applicationsAccepting(desk: Pick<FairDesk, "published" | "applicationsOpen" | "applyCloses">, now = new Date()) {
  if (!desk.published || !desk.applicationsOpen || !desk.applyCloses) return false;
  const end = new Date(`${desk.applyCloses}T23:59:59+09:00`);
  return now.getTime() <= end.getTime();
}

export function applicationProblems(app: Pick<FairApplication, "gallery" | "boothTypeId" | "history" | "message">, desk: Pick<FairDesk, "boothTypes">): string[] {
  const problems: string[] = [];
  const g = app.gallery;
  if (!g.nameKo.trim() || !g.nameEn.trim()) problems.push("name");
  if (!g.contactName.trim() || !isEmail(g.contactEmail)) problems.push("contact");
  if (!desk.boothTypes.some(type => type.id === app.boothTypeId)) problems.push("booth");
  if (app.history.length > fairLimits.history || app.message.length > fairLimits.message) problems.push("length");
  if (g.website && !/^https?:\/\//.test(g.website)) problems.push("website");
  return problems;
}

/** What is still missing before a booth's works can be submitted. */
export function exhibitProblems(app: Pick<FairApplication, "artists" | "works">): string[] {
  const problems: string[] = [];
  if (!app.artists.length) problems.push("artists");
  if (app.artists.some(artist => !artist.nameKo.trim() || !artist.nameEn.trim())) problems.push("artist-names");
  if (!app.works.length) problems.push("works");
  if (app.works.some(work => !app.artists.some(artist => artist.id === work.artistId))) problems.push("work-artist");
  if (app.works.some(work => !work.titleKo.trim() || !work.titleEn.trim())) problems.push("titles");
  if (app.works.some(work => !work.imageUrl)) problems.push("images");
  if (app.works.some(work => work.priceDisplay === "price" && !/^\d+(\.\d+)?$/.test(work.price.replace(/,/g, "")))) problems.push("prices");
  if (app.artists.length > fairLimits.artists || app.works.length > fairLimits.works) problems.push("count");
  return problems;
}

export function workSize(work: Pick<FairWork, "height" | "width" | "depth" | "unit">) {
  const parts = [work.height, work.width, work.depth].map(value => value.trim()).filter(Boolean);
  return parts.length ? `${parts.join(" × ")} ${work.unit}` : "";
}

export function formatPrice(work: Pick<FairWork, "price" | "currency">) {
  const amount = Number(work.price.replace(/,/g, ""));
  if (!Number.isFinite(amount)) return work.price;
  const symbol: Record<string, string> = { KRW: "₩", USD: "$", JPY: "¥", EUR: "€" };
  return `${symbol[work.currency] || ""}${amount.toLocaleString("en-US")}`;
}

/** File name the committee can use when collecting images: gallery_artist_title_year. */
export function suggestedFileName(app: FairApplication, work: FairWork) {
  const artist = app.artists.find(item => item.id === work.artistId);
  const part = (value = "") => value.trim().replace(/[\\/:*?"<>|\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const ext = (work.imageUrl.split("?")[0].split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  return [app.boothNumber, app.gallery.nameEn || app.gallery.nameKo, artist?.nameEn || artist?.nameKo, work.titleEn || work.titleKo, work.year].map(part).filter(Boolean).join("_") + `.${ext}`;
}

/** Spreadsheet text with a byte-order mark so Excel opens Korean correctly. */
export function toCsv(rows: string[][]) {
  // A leading = or @ (or + / - before a non-digit) would run as a formula in Excel.
  const formula = (value: string) => /^[=@]|^[+\-][^\d\s]/.test(value);
  const cell = (value: string) => /[",\n\r]/.test(value) || formula(value) ? `"${(formula(value) ? "'" : "") + value.replace(/"/g, '""')}"` : value;
  return "\ufeff" + rows.map(row => row.map(value => cell(String(value ?? ""))).join(",")).join("\r\n");
}

export function worksCsv(apps: FairApplication[]) {
  const header = ["부스 Booth", "갤러리 Gallery (KO)", "Gallery (EN)", "작가 Artist (KO)", "Artist (EN)", "제목 Title (KO)", "Title (EN)", "연도 Year", "재료 Medium (KO)", "Medium (EN)", "크기 Size", "가격 표시 Price display", "가격 Price", "통화 Currency", "이미지 Image URL", "추천 파일명 File name"];
  const rows = apps.flatMap(app => app.works.map(work => {
    const artist = app.artists.find(item => item.id === work.artistId);
    return [app.boothNumber, app.gallery.nameKo, app.gallery.nameEn, artist?.nameKo || "", artist?.nameEn || "", work.titleKo, work.titleEn, work.year, work.mediumKo, work.mediumEn, workSize(work), work.priceDisplay, work.priceDisplay === "price" ? work.price : "", work.currency, work.imageUrl, suggestedFileName(app, work)];
  }));
  return toCsv([header, ...rows]);
}

export function applicationsCsv(apps: FairApplication[], desk: Pick<FairDesk, "boothTypes">) {
  const header = ["갤러리 Gallery (KO)", "Gallery (EN)", "도시 City", "주소 Address", "웹사이트 Website", "인스타그램 Instagram", "담당자 Contact", "이메일 Email", "전화 Phone", "부스 타입 Booth type", "상태 Status", "입금 Payment", "부스 번호 Booth no.", "출품 정보 Exhibits", "작품 수 Works", "참가 이력 History", "메시지 Message"];
  const rows = apps.map(app => [app.gallery.nameKo, app.gallery.nameEn, app.gallery.city, app.gallery.address, app.gallery.website, app.gallery.instagram, app.gallery.contactName, app.gallery.contactEmail, app.gallery.contactPhone, desk.boothTypes.find(type => type.id === app.boothTypeId)?.name || app.boothTypeId, app.status, app.paymentStatus, app.boothNumber, app.exhibitStatus, String(app.works.length), app.history, app.message]);
  return toCsv([header, ...rows]);
}

/** Public copy of one booth, written when the committee publishes. Prices appear only where the gallery chose to show them. */
export type PublicExhibitor = {
  id: string; fairId: string; boothNumber: string;
  gallery: { nameKo: string; nameEn: string; city: string; website: string; instagram: string };
  artists: FairArtist[];
  works: (Omit<FairWork, "price" | "priceDisplay"> & { priceLabel: string; status: "available" | "inquiry" | "sold" | "none" })[];
  published: boolean;
};

export function publicExhibitor(app: FairApplication): PublicExhibitor {
  return {
    id: app.uid, fairId: app.fairId, boothNumber: app.boothNumber,
    gallery: { nameKo: app.gallery.nameKo, nameEn: app.gallery.nameEn, city: app.gallery.city, website: app.gallery.website, instagram: app.gallery.instagram },
    artists: app.artists,
    works: app.works.map(({ price, priceDisplay, ...work }) => ({
      ...work,
      priceLabel: priceDisplay === "price" ? formatPrice({ price, currency: work.currency }) : "",
      status: priceDisplay === "sold" ? "sold" as const : priceDisplay === "price" ? "available" as const : priceDisplay === "inquiry" ? "inquiry" as const : "none" as const,
    })),
    published: true,
  };
}

/** Booths go public once confirmed and their works are submitted. */
export const readyToPublish = (app: FairApplication) => app.status === "confirmed" && app.exhibitStatus === "submitted";

export function confirmationMail(desk: FairDesk, app: FairApplication, locale: "ko" | "en") {
  const booth = desk.boothTypes.find(type => type.id === app.boothTypeId);
  const title = locale === "ko" ? desk.title.ko || desk.title.en : desk.title.en || desk.title.ko;
  const subject = locale === "ko" ? `[${title}] 참가 확정 안내` : `[${title}] Your booth is confirmed`;
  const body = locale === "ko"
    ? [`${app.gallery.contactName || app.gallery.nameKo}님, 안녕하세요.`, "", `${app.gallery.nameKo} 갤러리의 ${title} 참가가 확정되었습니다.`, booth ? `부스: ${booth.name}${booth.size ? ` (${booth.size})` : ""}${booth.fee ? ` · 참가비 ${booth.fee}` : ""}` : "", app.boothNumber ? `부스 번호: ${app.boothNumber}` : "", "", "입금 방법과 기한은 운영위원회 안내를 따라 주세요.", "출품 작가와 작품 정보는 U.A.U 부스 페이지에서 입력해 주세요.", "", title].filter(line => line !== undefined).join("\n")
    : [`Dear ${app.gallery.contactName || app.gallery.nameEn},`, "", `${app.gallery.nameEn}'s participation in ${title} is confirmed.`, booth ? `Booth: ${booth.name}${booth.size ? ` (${booth.size})` : ""}${booth.fee ? ` · Fee ${booth.fee}` : ""}` : "", app.boothNumber ? `Booth number: ${app.boothNumber}` : "", "", "Please follow the committee's instructions for payment.", "Add your artists and works on your U.A.U booth page.", "", title].join("\n");
  return { to: app.gallery.contactEmail, subject, body };
}

export function mailtoLink(mail: { to: string; subject: string; body: string }) {
  return `mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`;
}

export const newLocalId = () => Math.random().toString(36).slice(2, 10);
