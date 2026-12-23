// Fair desk: a small art fair committee recruits galleries, confirms them,
// collects each booth's artists and works (Korean and English) and publishes
// an exhibitor page. Money never passes through U.A.U: the committee takes
// booth fees to its own account and only ticks "paid" here.
// Plain data and pure helpers, safe on the server and in tests.

export type Bilingual = { ko: string; en: string };

export type BoothType = { id: string; name: string; size: string; fee: string };

/** A dated step every confirmed gallery must finish. "exhibits" is done when works are submitted. */
export type Deadline = { id: string; kind: "exhibits" | "custom"; label: string; due: string };
/** A booth drawn on the floor plan, in percent of the plan's width and height. */
export type BoothSpot = { id: string; number: string; x: number; y: number; w: number; h: number };
export type ScheduleItem = { id: string; label: string; date: string; time: string };
export type FloorPlan = { imageUrl: string; aspect: number };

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
  deadlines: Deadline[];
  floorPlan: FloorPlan;
  booths: BoothSpot[];
  schedule: ScheduleItem[];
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
  /** Move-in time the committee gives this gallery. */
  loadInSlot: string;
  /** Custom deadlines the gallery marked as done. */
  doneDeadlines: string[];
};

export const fairLimits = {
  staff: 5, boothTypes: 8, artists: 30, works: 60,
  short: 80, notice: 4000, history: 1200, message: 800, revisionNote: 600,
  deadlines: 10, booths: 200, schedule: 12, noticeBody: 3000, inquiry: 1000,
} as const;

export const emptyGallery: GalleryInfo = { nameKo: "", nameEn: "", city: "", address: "", website: "", instagram: "", contactName: "", contactEmail: "", contactPhone: "" };

export function emptyDesk(id: string, ownerUid: string): FairDesk {
  return {
    id, ownerUid, staffEmails: [], title: { ko: "", en: "" }, city: "", venue: "",
    startDate: "", endDate: "", applyCloses: "", notice: { ko: "", en: "" },
    boothTypes: [{ id: "a", name: "A", size: "", fee: "" }], contactEmail: "", rulesUrl: "",
    published: false, applicationsOpen: false, exhibitorsPublished: false,
    deadlines: [{ id: "exhibits", kind: "exhibits", label: "작품 정보 제출 · Works", due: "" }],
    floorPlan: { imageUrl: "", aspect: 0.62 }, booths: [], schedule: [],
  };
}

export function newApplication(fairId: string, uid: string, gallery: GalleryInfo = emptyGallery): FairApplication {
  return {
    id: uid, fairId, uid, gallery: { ...gallery }, boothTypeId: "", history: "", message: "",
    status: "received", paymentStatus: "unpaid", boothNumber: "", exhibitStatus: "none", revisionNote: "",
    artists: [], works: [], loadInSlot: "", doneDeadlines: [],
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
  if (desk.deadlines.length > fairLimits.deadlines || desk.deadlines.some(item => !item.label.trim() || (item.due && !isDate(item.due)))) problems.push("deadlines");
  if (desk.schedule.length > fairLimits.schedule || desk.schedule.some(item => !item.label.trim() || (item.date && !isDate(item.date)))) problems.push("schedule");
  if (desk.booths.length > fairLimits.booths || new Set(desk.booths.map(item => item.number.trim())).size !== desk.booths.length || desk.booths.some(item => !item.number.trim())) problems.push("spots");
  if (desk.floorPlan.imageUrl && !/^https:\/\//.test(desk.floorPlan.imageUrl)) problems.push("plan");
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

// ---- Deadlines and notices ----

export function deadlineDone(app: Pick<FairApplication, "exhibitStatus" | "doneDeadlines">, deadline: Deadline) {
  return deadline.kind === "exhibits" ? app.exhibitStatus === "submitted" : app.doneDeadlines.includes(deadline.id);
}

/** Confirmed galleries that haven't finished a deadline. */
export function missingFor(apps: FairApplication[], deadline: Deadline) {
  return apps.filter(app => app.status === "confirmed" && !deadlineDone(app, deadline));
}

export function reminderMail(desk: FairDesk, deadline: Deadline, apps: FairApplication[]) {
  const title = desk.title.ko || desk.title.en;
  return {
    to: desk.contactEmail || "",
    bcc: apps.map(app => app.gallery.contactEmail).filter(Boolean).join(","),
    subject: `[${title}] ${deadline.label} 마감 안내${deadline.due ? ` (${deadline.due})` : ""}`,
    body: [`안녕하세요, ${title} 운영위원회입니다.`, "", `'${deadline.label}' 마감${deadline.due ? `이 ${deadline.due}` : ""}이에요. 아직 완료되지 않은 것으로 보여 안내드려요.`, "U.A.U 부스 페이지에서 확인해 주세요.", "", title].join("\n"),
  };
}

export function mailtoWithBcc(mail: { to: string; bcc: string; subject: string; body: string }) {
  return `mailto:${encodeURIComponent(mail.to)}?bcc=${encodeURIComponent(mail.bcc)}&subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`;
}

export type FairNotice = { id: string; fairId: string; title: string; body: string; createdAt?: string };

// ---- Booth map ----

export const clampPercent = (value: number) => Math.min(100, Math.max(0, Math.round(value * 10) / 10));

export function spotFor(desk: Pick<FairDesk, "booths">, boothNumber: string) {
  const key = boothNumber.trim().toLowerCase();
  return key ? desk.booths.find(item => item.number.trim().toLowerCase() === key) : undefined;
}

/** Booth numbers on the map that no confirmed gallery holds, and galleries whose number isn't on the map. */
export function mapGaps(desk: Pick<FairDesk, "booths">, apps: Pick<FairApplication, "status" | "boothNumber" | "gallery">[]) {
  const confirmed = apps.filter(app => app.status === "confirmed");
  const taken = new Set(confirmed.map(app => app.boothNumber.trim().toLowerCase()).filter(Boolean));
  return {
    empty: desk.booths.filter(item => !taken.has(item.number.trim().toLowerCase())).map(item => item.number),
    unplaced: confirmed.filter(app => !spotFor(desk, app.boothNumber)).map(app => app.gallery.nameKo || app.gallery.nameEn),
  };
}

// ---- QR, inquiries and private sales ----

/** Address a QR code opens: one work in one booth. */
export const workKey = (uid: string, workId: string) => `${uid}~${workId}`;
export function parseWorkKey(key: string) {
  const split = key.indexOf("~");
  return split > 0 ? { uid: key.slice(0, split), workId: key.slice(split + 1) } : null;
}

export type FairInquiry = { id: string; fairId: string; galleryUid: string; workId: string; workTitle: string; name: string; contact: string; contactKey?: string; message: string; createdAt?: string };

export const inquiryDailyCap = 30;

export function inquiryProblems(input: Pick<FairInquiry, "name" | "contact" | "message">) {
  const problems: string[] = [];
  const contact = input.contact.trim();
  if (!input.name.trim() || input.name.length > 60) problems.push("inquiry-name");
  if (!contact || contact.length > 120 || !(/^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(contact) || /^[+]?[0-9 ()-]{8,20}$/.test(contact))) problems.push("inquiry-contact");
  if (!input.message.trim() || input.message.length > fairLimits.inquiry) problems.push("inquiry-message");
  if (/(https?:\/\/|www\.)/i.test(input.message)) problems.push("inquiry-link");
  return problems;
}

/** A short key for one contact, so the same person can't send the same work twice. */
export function contactKey(contact: string) {
  const clean = contact.trim().toLowerCase().replace(/[\s()-]/g, "");
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < clean.length; i++) {
    a = Math.imul(a ^ clean.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ clean.charCodeAt(clean.length - 1 - i), 0x01000193) >>> 0;
  }
  return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).slice(0, 16);
}

export const kstDayNumber = (now = new Date()) => Number(new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, ""));

export const saleStatuses = ["sold", "reserved"] as const;
/** A gallery's own sale record for one work. Only that gallery can read it. */
export type SaleEntry = { workId: string; status: (typeof saleStatuses)[number]; amount: string; note: string };

export function saleTotals(entries: SaleEntry[], works: Pick<FairWork, "id" | "currency">[]) {
  const totals: Record<string, number> = {};
  for (const entry of entries) {
    if (entry.status !== "sold") continue;
    const amount = Number(entry.amount.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const currency = works.find(work => work.id === entry.workId)?.currency || "KRW";
    totals[currency] = (totals[currency] || 0) + amount;
  }
  return { sold: entries.filter(entry => entry.status === "sold").length, reserved: entries.filter(entry => entry.status === "reserved").length, totals };
}

/** Public copy of a booth's works after the gallery marks sales: sold works say sold, no amount. */
export function withSoldMarks(works: PublicExhibitor["works"], entries: SaleEntry[]): PublicExhibitor["works"] {
  const sold = new Set(entries.filter(entry => entry.status === "sold").map(entry => entry.workId));
  return works.map(work => sold.has(work.id) ? { ...work, status: "sold", priceLabel: "" } : work);
}
