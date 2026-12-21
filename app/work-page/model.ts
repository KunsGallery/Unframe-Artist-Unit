// Store detail page for one artwork: what is saved, what is derived, and the
// five 860px sheets. Design: the Rosa Kang page confirmed on 2026-12-20.
import type { ArtistSiteWork } from "../profile";

export type Pair = [string, string];
export type ClosePoint = { x: number; y: number; size: number; title: string; text: string };
export type PageCopy = {
  accent: string;
  hero: Pair; quote: string;
  artistHeading: Pair; artistBody: string;
  workHeading: Pair; workBody: string;
  palette: { color: string; name: string }[];
  closerHeading: Pair; points: ClosePoint[];
  roomTexts: string[];
  collectHeading: Pair; collectItems: { title: string; text: string }[];
  closing: Pair;
};
export type ShippingMethod = "parcel" | "art" | "pickup";
export type PageSettings = { kind: "original" | "edition"; country: string; shippingMethod: ShippingMethod; shippingCost: number };
export type WorkPage = { ownerUid: string; workId: string; status: "draft" | "ready"; drafts: number; copy: PageCopy; settings: PageSettings };
export type StoreProduct = { ownerUid: string; workId: string; status: "creating" | "created"; productNo: number; productCode: string };

export type PageFacts = { title: string; artist: string; year: string; medium: string; frame: ArtistSiteWork["frame"]; height: number; width: number };
export type PageImages = { art: string; crops: string[]; gallery?: string; lean?: string; hands?: string; rooms: { title: string; src: string }[] };

export const maxDrafts = 5;
export const defaultSettings: PageSettings = { kind: "original", country: "대한민국", shippingMethod: "parcel", shippingCost: 0 };
export const shippingLabels: Record<ShippingMethod, { ko: string; en: string }> = {
  parcel: { ko: "택배", en: "Parcel" },
  art: { ko: "미술품 전문 운송", en: "Art courier" },
  pickup: { ko: "직접 전달·방문 수령", en: "Hand delivery or pickup" },
};

const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/\r/g, "").trim().slice(0, max) : "";
const line = (value: unknown, max: number) => text(value, max).replace(/\s+/g, " ");
const pair = (value: unknown): Pair => { const list = Array.isArray(value) ? value : []; return [line(list[0], 40), line(list[1], 40)]; };
const unit = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
const hex = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
const list = (value: unknown): Record<string, unknown>[] => Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];

/** Anything read from the AI or the database becomes a complete, bounded copy. */
export function cleanCopy(value: unknown): PageCopy {
  const input = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const points = list(input.points), items = list(input.collectItems), rooms = Array.isArray(input.roomTexts) ? input.roomTexts : [];
  return {
    accent: hex(input.accent, "#3b4a6b"),
    hero: pair(input.hero), quote: text(input.quote, 160),
    artistHeading: pair(input.artistHeading), artistBody: text(input.artistBody, 600),
    workHeading: pair(input.workHeading), workBody: text(input.workBody, 600),
    palette: list(input.palette).slice(0, 4).map((item) => ({ color: hex(item.color, "#888888"), name: line(item.name, 14) })),
    closerHeading: pair(input.closerHeading),
    points: [0, 1, 2].map((index) => ({ x: unit(points[index]?.x, 0.5), y: unit(points[index]?.y, 0.2 + index * 0.3), size: Math.min(0.8, Math.max(0.2, unit(points[index]?.size, 0.4))), title: line(points[index]?.title, 24), text: text(points[index]?.text, 180) })),
    roomTexts: [0, 1, 2].map((index) => text(rooms[index], 120)),
    collectHeading: pair(input.collectHeading),
    collectItems: [0, 1].map((index) => ({ title: line(items[index]?.title, 20), text: text(items[index]?.text, 120) })),
    closing: pair(input.closing),
  };
}

export function cleanSettings(value: unknown): PageSettings {
  const input = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const cost = Number(input.shippingCost);
  return {
    kind: input.kind === "edition" ? "edition" : "original",
    country: line(input.country, 30) || defaultSettings.country,
    shippingMethod: input.shippingMethod === "art" || input.shippingMethod === "pickup" ? input.shippingMethod : "parcel",
    shippingCost: Number.isFinite(cost) ? Math.min(10_000_000, Math.max(0, Math.round(cost))) : 0,
  };
}

/** Names of the parts still empty, so an unfinished page cannot be sent on. */
export function missingCopy(copy: PageCopy): string[] {
  const missing: string[] = [];
  if (!copy.hero[0] || !copy.hero[1]) missing.push("첫 제목");
  if (!copy.workHeading[0] || !copy.workBody) missing.push("작품 설명");
  if (copy.points.some((point) => !point.title || !point.text)) missing.push("가까이 보기");
  if (!copy.closing[0]) missing.push("마지막 문장");
  return missing;
}

/** Null when the size is missing: every scene is drawn to the work's real size. */
export function pageFacts(work: ArtistSiteWork, artist: string): PageFacts | null {
  const scale = work.sizeUnit === "mm" ? 0.1 : 1;
  const height = Number(work.sizeHeight) * scale, width = Number(work.sizeWidth) * scale;
  if (!(height > 0) || !(width > 0) || !work.imageUrl || !work.title.trim()) return null;
  return { title: work.title.trim(), artist: artist.trim(), year: work.year?.trim() || "", medium: work.medium?.trim() || "", frame: work.frame, height: Math.round(height * 10) / 10, width: Math.round(width * 10) / 10 };
}

export const isFlatWork = (facts: PageFacts) => facts.frame !== "none";
/** The held and leaning photos show a 34 × 53 panel, so only that shape fits. */
export const fitsHeldScene = (facts: PageFacts) => isFlatWork(facts) && Math.abs(Math.log((facts.width / facts.height) / (34 / 53))) < 0.09 && facts.height >= 35 && facts.height <= 75;

/** A photo that still shows its frame or wall, or a swapped height and width, would be stretched. */
export const photoMatchesSize = (facts: PageFacts, photoWidth: number, photoHeight: number) => Math.abs(Math.log((photoWidth / photoHeight) / (facts.width / facts.height))) < 0.06;

const channels = (color: string) => [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
const luminance = (color: string) => { const [r, g, b] = channels(color).map((value) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (high + 0.05) / (low + 0.05); };
/** Moves a colour toward black or white until it reads on the given background. */
export function readable(color: string, background: string) {
  const target = luminance(background) > 0.4 ? 0 : 255;
  for (let step = 0; step <= 20; step += 1) {
    const mixed = `#${channels(color).map((value) => Math.round(value + (target - value) * step / 20).toString(16).padStart(2, "0")).join("")}`;
    if (contrast(mixed, background) >= 4.5) return mixed;
  }
  return target ? "#ffffff" : "#000000";
}

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragraphs = (value: string) => value.split(/\n+/).map((item) => item.trim()).filter(Boolean).map((item) => `<p>${esc(item)}</p>`).join("");
const number = (value: number) => String(value);

function care(medium: string): [string, string[]] {
  const common = ["직사광선이 닿지 않는 곳에 걸어주세요. 오래 노출되면 색이 바랠 수 있습니다.", "습기가 많은 욕실·주방 근처나 냉난방기 바람이 바로 닿는 곳은 피해주세요."];
  if (/캔버스|canvas|린넨|linen/i.test(medium)) return ["캔버스 작품, 이렇게 보관해주세요", [...common, "화면은 손으로 직접 만지지 말고, 먼지는 마른 붓으로 가볍게 털어주세요.", "옮길 때는 화면 대신 옆면을 잡아주세요."]];
  if (/종이|한지|장지|paper/i.test(medium)) return ["종이 작품, 이렇게 보관해주세요", [...common, "종이는 습기에 약합니다. 물기나 젖은 손이 닿지 않게 해주세요.", "화면은 손으로 직접 만지지 말고, 옮길 때는 가장자리를 받쳐 들어주세요."]];
  return ["작품, 이렇게 보관해주세요", [...common, "표면은 손으로 직접 만지지 말고, 먼지는 마른 붓으로 가볍게 털어주세요.", "옮길 때는 두 손으로 받쳐 들어주세요."]];
}

/** HTML of each sheet. All saved text is escaped; `images` are data addresses made in the browser. */
export function pageSheets(facts: PageFacts, rawCopy: PageCopy, settings: PageSettings, images: PageImages): string[] {
  const copy = cleanCopy(rawCopy);
  const size = `${number(facts.height)} × ${number(facts.width)} cm`;
  const edition = settings.kind === "edition";
  const artist = esc(facts.artist), title = esc(facts.title);
  const form = facts.frame === "framed" ? "액자 포함" : facts.frame === "unframed" ? "액자 없음" : "";
  let section = 0;
  const h = (tag: string, [a, b]: Pair) => `<${tag}>${esc(a)}${b ? `<br /><em>${esc(b)}</em>` : ""}</${tag}>`;
  const kicker = (value: string, numbered = true) => `<div class="kicker">${numbered ? `${String(section += 1).padStart(2, "0")} — ` : ""}${value}</div>`;
  const scene = (src: string) => `<div class="room"><img src="${src}" alt="" /><span class="stagetag">연출 이미지 · 실제와 다를 수 있습니다</span></div>`;
  const figure = (src: string, heading: string, body: string) => `<figure>${scene(src)}<div class="cap"><h3>${esc(heading)}</h3><p>${esc(body)}</p></div></figure>`;
  const disc = (value: string) => `<p class="disc">${value}</p>`;
  const list: { name: string; dark?: boolean; html: string }[] = [];

  const meta = ([["작가", facts.artist], ["제작", facts.year], ["크기", size], ["재료", facts.medium]] as Pair[]).filter((row) => row[1]).map(([key, value]) => `<div>${key}<b>${esc(value)}</b></div>`).join("");
  list.push({ name: "작품 소개", html: `<div class="brand"><b>UNFRAME</b><span>SHOP</span></div>
    <section class="hero" data-part="hero"><div class="hero-copy">${kicker(`${edition ? "LIMITED EDITION" : "ORIGINAL ARTWORK"}${facts.year ? ` · ${esc(facts.year)}` : ""}`, false)}${h("h1", copy.hero)}<p class="work-title">${title}</p><div class="meta">${meta}</div></div>
    <div class="hero-image">${images.gallery ? scene(images.gallery) : `<div class="plain"><img src="${images.art}" alt="" /></div>`}</div></section>
    ${copy.quote ? `<section class="statement center" data-part="hero">${kicker("ARTIST NOTE", false)}<p class="quote">${esc(copy.quote).replace(/\n/g, "<br />")}</p><p class="sig">글 | ${artist}</p></section>` : ""}
    ${copy.artistBody ? `<section class="pad artist tint" data-part="artist">${kicker("THE ARTIST")}${h("h2", copy.artistHeading)}<div class="cols"><div class="name"><b>${artist}</b></div><div>${paragraphs(copy.artistBody)}</div></div></section>` : ""}` });

  const palette = copy.palette.map(({ color, name }) => `<div style="background:${color};color:${readable(color, color)}">${esc(name)}</div>`).join("");
  list.push({ name: "작품 들여다보기", dark: true, html: `<section class="pad" data-part="work">${kicker("THE WORK")}${h("h2", copy.workHeading)}<div class="work-body">${paragraphs(copy.workBody)}</div>${palette ? `<div class="palette">${palette}</div>${disc("작품 사진에서 고른 색으로, 실제 색감과 다를 수 있습니다.")}` : ""}</section>
    <section class="pad dark" data-part="closer">${kicker("CLOSER")}${h("h2", copy.closerHeading)}${copy.points.map((point, index) => `<div class="point${index % 2 ? " rev" : ""}"><img class="crop" src="${images.crops[index] || images.art}" alt="" /><div><div class="num">${["I.", "II.", "III."][index]}</div><h3>${esc(point.title)}</h3><p>${esc(point.text)}</p></div></div>`).join("")}${disc("부분 확대 이미지는 작품 사진 기준입니다.")}</section>` });

  if (images.lean && images.hands) list.push({ name: "우리 집에 도착한 날", html: `<section class="pad display" data-part="rooms">${kicker("ARRIVAL")}${h("h2", ["우리 집에 도착한 날,", "어디에 둘까요."])}<p class="lead">${facts.frame === "framed" ? "받은 그대로 걸거나," : "바로 걸거나,"} 선반 위에 기대어 두어도 좋습니다. 자리를 정하기 전, 두 손으로 들고 여기저기 대어 보는 시간도 작품을 들이는 즐거움입니다.</p>
    ${figure(images.lean, "선반 위에 기대어", "못을 박지 않아도 됩니다. 수납장이나 선반 위에 기대어 두면, 계절이나 기분에 따라 자리를 쉽게 바꿀 수 있습니다.")}${figure(images.hands, "자리를 찾는 순간", "이 벽, 저 선반에 대어 보며 작품이 놓일 자리를 찾아보세요.")}${disc("공간 이미지는 작품 이미지를 합성한 연출 이미지로, 실제 모습과 다를 수 있습니다.")}</section>` });

  if (images.rooms.length) list.push({ name: "이렇게 걸어보세요", html: `<section class="pad display" data-part="rooms">${kicker("DISPLAY")}${h("h2", ["이렇게 걸어보세요,", `${["한", "두", "세"][images.rooms.length - 1]} 개의 공간.`])}<p class="lead">가구 크기를 기준으로, ${size} 작품을 일상의 공간에 걸어 보았습니다.</p>${images.rooms.map((room, index) => figure(room.src, room.title, copy.roomTexts[index] || "")).join("")}${disc("공간 이미지는 작품 이미지를 합성한 연출 이미지로, 실제 설치 모습과 다를 수 있습니다.")}</section>` });

  const scale = Math.min(7, 500 / (29.7 + facts.width), 520 / facts.height);
  const shape = facts.height > facts.width * 1.08 ? "세로로 선 화면," : facts.width > facts.height * 1.08 ? "가로로 펼친 화면," : "네 변이 고른 화면,";
  const firstItem = edition ? { title: "한정 수량", text: "정해진 수량만 제작한 에디션 작품입니다." } : { title: "세상에 한 점", text: "인쇄물이 아닌, 작가가 직접 만든 원작입니다." };
  const items = [firstItem, ...copy.collectItems].filter((item) => item.title && item.text);
  const rows = ([["작가", facts.artist], ["작품명", facts.title], ["제작연도", facts.year], ["크기", `${size} (세로 × 가로)`], ["재료", facts.medium], ["형태", form], ["구분", edition ? "에디션" : "원작"], ["보증서", "작가 발행, 재발급 불가"]] as Pair[]).filter((row) => row[1]);
  const [careTitle, careItems] = care(facts.medium);
  const faq: Pair[] = [
    edition ? ["에디션 작품인가요?", "네, 정해진 수량만 제작한 에디션 작품입니다."] : ["인쇄물이 아닌 원작인가요?", "네, 작가가 직접 만든 원작입니다."],
    ["보증서가 있나요?", "작가가 구매자에게 작품 보증서를 발행합니다. 작품당 한 번만 발행되며, 재발급되지 않습니다."],
    ...(form ? [["액자가 포함되나요?", facts.frame === "framed" ? "네, 액자를 포함한 작품입니다." : "아니요, 액자 없이 작품만 보내드립니다."] as Pair] : []),
    ["사진과 실제 색이 다른가요?", "화면과 조명에 따라 조금 다르게 보일 수 있습니다. 공간 이미지는 연출용입니다."],
    ["배송과 교환은 어떻게 되나요?", "작가가 정한 방법으로 보내며, 배송비는 구매 페이지에 표시됩니다. 교환과 환불은 언프레임 스토어 규정에 따릅니다."],
  ];
  list.push({ name: "크기 · 소장 안내 · 작품 정보", dark: true, html: `<section class="pad center size">${kicker("SIZE")}${h("h2", [shape, `${size}.`])}
    <div class="size-cmp"><figure><div class="a3" style="width:${29.7 * scale}px;height:${42 * scale}px"></div><figcaption>A3 용지<br />29.7 × 42 cm</figcaption></figure><figure><img class="flat" src="${images.art}" alt="" style="width:${facts.width * scale}px;height:${facts.height * scale}px" /><figcaption>작품<br />${size}</figcaption></figure><div class="legend"><div><strong>${number(facts.height)} cm</strong>세로</div><div><strong>${number(facts.width)} cm</strong>가로</div></div></div></section>
    <section class="pad dark collect" data-part="collect">${kicker("COLLECTING")}${h("h2", copy.collectHeading)}<div class="items">${items.map((item, index) => `<div><b>${["i.", "ii.", "iii."][index]}</b><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></div>`).join("")}</div></section>
    <section class="pad info" data-part="sale"><div class="cols"><h2>작품을<br />소장하기 전에.</h2><div class="info-table"><dl>${rows.map(([key, value]) => `<dt>${key}</dt><dd>${esc(value)}</dd>`).join("")}</dl><p class="note">가격과 배송비는 구매 페이지에서 확인해주세요.</p></div></div></section>
    <section class="care"><div class="care-box"><h3>${careTitle}</h3><ul>${careItems.map((item) => `<li>${item}</li>`).join("")}</ul></div></section>
    <section class="pad tint">${kicker("FAQ")}${h("h2", ["궁금한 점을", "먼저 살펴보세요."])}<div class="faq">${faq.map(([question, answer]) => `<div><b>${question}</b><p>${answer}</p></div>`).join("")}</div></section>
    <section class="dark center ending" data-part="collect">${kicker("UNFRAME ART", false)}${h("h2", copy.closing)}<p>${[facts.artist, facts.title, facts.year, size].filter(Boolean).map(esc).join(" · ")}</p></section>` });

  const style = `--accent:${readable(copy.accent, "#eeeae0")};--accent-light:${readable(copy.accent, "#1d1c1a")}`;
  return list.map((sheet, index) => `<div class="sheet" style="${style}"><div class="topbar"><span class="en">UNFRAME ART · ${edition ? "LIMITED EDITION" : "ORIGINAL WORK"}</span><span>${artist} 작품 상세페이지 · ${index + 1}/${list.length}</span></div>${sheet.html}<div class="sheetfoot${sheet.dark ? " dk" : ""}"><span>${index + 1 < list.length ? `다음: ${list[index + 1].name}` : "구매는 구매하기 버튼에서 진행됩니다"}</span><i></i><span class="en">${index + 1} OF ${list.length}</span></div></div>`);
}
