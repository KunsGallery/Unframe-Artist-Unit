// Art fairs the profile wizard suggests while an artist types a fair name.
// The built-in list holds fairs whose official names were checked by hand;
// fairs that admins approve later live in the `art_fairs` collection and are
// merged in at runtime. A fair the list does not know is saved as typed and
// flagged `fairRequested` so admins can add it.

export type ArtFair = {
  id: string;
  ko: string;
  en: string;
  short?: string;
  /** "도시, 나라" as shown in the suggestion list. */
  city: string;
  aliases: string[];
  formerNames?: string[];
};

export const builtInArtFairs: ArtFair[] = [
  { id: "kiaf-seoul", ko: "키아프 서울", en: "Kiaf SEOUL", short: "Kiaf", city: "서울, 한국", aliases: ["KIAF", "키아프", "한국국제아트페어", "Korea International Art Fair"] },
  { id: "frieze-seoul", ko: "프리즈 서울", en: "Frieze Seoul", city: "서울, 한국", aliases: [] },
  { id: "galleries-art-fair", ko: "화랑미술제", en: "Galleries Art Fair", city: "서울, 한국", aliases: [] },
  { id: "art-busan", ko: "아트부산", en: "Art Busan", city: "부산, 한국", aliases: [] },
  { id: "bama", ko: "부산국제화랑아트페어", en: "BAMA", short: "BAMA", city: "부산, 한국", aliases: ["Busan Annual Market of Art", "바마"] },
  { id: "daegu-international-art-fair", ko: "대구국제아트페어", en: "Daegu International Art Fair", short: "Diaf", city: "대구, 한국", aliases: ["디아프"], formerNames: ["대구아트페어"] },
  { id: "k-art-fair-daejeon", ko: "K-Art Fair 대전", en: "K-Art Fair Daejeon", short: "DICAF", city: "대전, 한국", aliases: ["케이아트페어"] },
  { id: "art-gwangju", ko: "아트광주", en: "Art Gwangju", city: "광주, 한국", aliases: [] },
  { id: "art-ono", ko: "ART OnO", en: "ART OnO", city: "서울, 한국", aliases: ["아트오앤오"] },
  { id: "urban-break", ko: "어반브레이크", en: "URBAN BREAK", city: "서울, 한국", aliases: [] },
  { id: "asyaaf", ko: "아시아프", en: "ASYAAF", short: "ASYAAF", city: "서울, 한국", aliases: [] },
  { id: "osaka-international-art", ko: "오사카 국제 아트페어", en: "OSAKA INTERNATIONAL ART", short: "OIA", city: "오사카, 일본", aliases: [] },
  { id: "art-basel", ko: "아트 바젤", en: "Art Basel", city: "바젤, 스위스", aliases: [] },
  { id: "art-basel-hong-kong", ko: "아트 바젤 홍콩", en: "Art Basel Hong Kong", city: "홍콩", aliases: ["ABHK"] },
  { id: "art-basel-miami-beach", ko: "아트 바젤 마이애미 비치", en: "Art Basel Miami Beach", city: "마이애미 비치, 미국", aliases: [] },
  { id: "art-basel-paris", ko: "아트 바젤 파리", en: "Art Basel Paris", city: "파리, 프랑스", aliases: [] },
  { id: "frieze-london", ko: "프리즈 런던", en: "Frieze London", city: "런던, 영국", aliases: [] },
  { id: "frieze-new-york", ko: "프리즈 뉴욕", en: "Frieze New York", city: "뉴욕, 미국", aliases: [] },
  { id: "frieze-los-angeles", ko: "프리즈 로스앤젤레스", en: "Frieze Los Angeles", city: "로스앤젤레스, 미국", aliases: ["Frieze LA"] },
  { id: "tefaf-maastricht", ko: "테파프 마스트리흐트", en: "TEFAF Maastricht", short: "TEFAF", city: "마스트리흐트, 네덜란드", aliases: [] },
  { id: "the-armory-show", ko: "아모리 쇼", en: "The Armory Show", city: "뉴욕, 미국", aliases: [] },
  { id: "art-dubai", ko: "아트 두바이", en: "Art Dubai", city: "두바이, UAE", aliases: [] },
  { id: "art-sg", ko: "아트 SG", en: "ART SG", city: "싱가포르", aliases: [] },
  { id: "tokyo-gendai", ko: "도쿄 겐다이", en: "Tokyo Gendai", city: "요코하마, 일본", aliases: [] },
  { id: "art-fair-tokyo", ko: "아트페어 도쿄", en: "Art Fair Tokyo", city: "도쿄, 일본", aliases: [] },
  { id: "art-taipei", ko: "아트 타이베이", en: "Art Taipei", city: "타이베이, 대만", aliases: [] },
  { id: "art-jakarta", ko: "아트 자카르타", en: "Art Jakarta", city: "자카르타, 인도네시아", aliases: [] },
  { id: "affordable-art-fair", ko: "어포더블 아트페어", en: "Affordable Art Fair", city: "여러 도시", aliases: ["AAF"] },
  { id: "nada-miami", ko: "나다 마이애미", en: "NADA Miami", short: "NADA", city: "마이애미, 미국", aliases: [] },
  { id: "art-central", ko: "아트 센트럴", en: "Art Central", city: "홍콩", aliases: [] },
];

const initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

/** Korean initial consonants, so "ㅋㅇ" finds 키아프. */
export function koreanInitials(text: string) {
  return Array.from(text).map((char) => {
    const code = char.charCodeAt(0) - 0xac00;
    return code >= 0 && code < 11172 ? initials[Math.floor(code / 588)] : char;
  }).join("");
}

/** Lower case, no years, no spaces or punctuation: "Art Busan 2025" → "artbusan". */
export function normalizeFairName(text: string) {
  return String(text || "").toLowerCase().replace(/(19|20)\d{2}/g, "").replace(/[\s\-_.·,'’()]/g, "");
}

const fairKeys = (fair: ArtFair) => [fair.ko, fair.en, fair.short || "", ...fair.aliases].filter(Boolean);

function editDistance(a: string, b: string) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

/** Up to seven fairs that match what the artist typed so far, best first. */
export function searchArtFairs(query: string, fairs: ArtFair[] = builtInArtFairs) {
  const normalized = normalizeFairName(query);
  if (!normalized) return [];
  const onlyInitials = /^[ㄱ-ㅎ]+$/.test(normalized);
  const typed = query.trim().toLowerCase();
  const scored: [number, ArtFair][] = [];
  for (const fair of fairs) {
    let score = 0;
    for (const key of fairKeys(fair)) {
      const candidate = normalizeFairName(key);
      if (onlyInitials) {
        const chosung = koreanInitials(candidate);
        if (chosung.startsWith(normalized)) score = Math.max(score, 3);
        else if (chosung.includes(normalized)) score = Math.max(score, 1);
        continue;
      }
      if (candidate.startsWith(normalized)) score = Math.max(score, key === fair.short ? 4 : 3);
      else if (key.toLowerCase().split(/[\s-]+/).some((word) => word.startsWith(typed))) score = Math.max(score, 2);
      else if (normalized.length > 1 && candidate.includes(normalized)) score = Math.max(score, 1);
    }
    if (score) scored.push([score, fair]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].en.localeCompare(b[1].en)).slice(0, 7).map(([, fair]) => fair);
}

/** The fair whose name, short name or alias is exactly what was typed. */
export function exactArtFair(query: string, fairs: ArtFair[] = builtInArtFairs) {
  const normalized = normalizeFairName(query);
  if (!normalized) return undefined;
  return fairs.find((fair) => [...fairKeys(fair), ...(fair.formerNames || [])].some((key) => normalizeFairName(key) === normalized));
}

/** Close spellings ("아트부싼" → 아트부산), for "혹시 이 페어인가요?". */
export function nearArtFairs(query: string, fairs: ArtFair[] = builtInArtFairs) {
  const normalized = normalizeFairName(query);
  if (normalized.length < 2) return [];
  const scored: [number, ArtFair][] = [];
  for (const fair of fairs) {
    let best = 99;
    for (const key of [...fairKeys(fair), ...(fair.formerNames || [])]) {
      const candidate = normalizeFairName(key);
      if (candidate === normalized) { best = 0; break; }
      best = Math.min(best, editDistance(normalized, candidate));
      if (normalized.length >= 3 && (candidate.includes(normalized) || normalized.includes(candidate))) best = Math.min(best, 1);
    }
    if (best <= Math.max(1, Math.floor(normalized.length / 4))) scored.push([best, fair]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, fair]) => fair);
}

/** Splits "서울, 한국" into the CV's city and country. */
export function fairPlace(fair: ArtFair) {
  const [city = "", country = ""] = fair.city.split(",").map((part) => part.trim());
  return { city, country: country || city };
}

export function mergeArtFairs(extra: ArtFair[]) {
  const byId = new Map(builtInArtFairs.map((fair) => [fair.id, fair]));
  for (const fair of extra) if (fair?.id && fair.en && fair.ko) byId.set(fair.id, { ...fair, aliases: fair.aliases || [] });
  return Array.from(byId.values());
}
