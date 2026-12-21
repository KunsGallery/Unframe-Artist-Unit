// Plain data, safe to import on the server as well as in the browser.
import type { UauAccountType } from "./profile";

export const accountTypes: Array<{ value: UauAccountType; en: string; ko: string }> = [
  { value: "artist", en: "Artist", ko: "아티스트" },
  { value: "curator", en: "Curator", ko: "큐레이터" },
  { value: "gallery", en: "Gallery / project space", ko: "갤러리 / 프로젝트 스페이스" },
  { value: "collector", en: "Collector", ko: "컬렉터" },
  { value: "director", en: "Director / producer", ko: "디렉터 / 프로듀서" },
  { value: "institution", en: "Institution", ko: "기관" },
];

export const roleNameKo = (value?: unknown) => accountTypes.find((item) => item.value === value)?.ko || String(value || "—");
