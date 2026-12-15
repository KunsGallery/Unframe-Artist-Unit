import { cookies } from "next/headers";
import type { Locale } from "./i18n-shared";

export function getServerLocale(): Locale {
  const cookieLocale = cookies().get("uau-locale")?.value;
  if (cookieLocale === "en" || cookieLocale === "ko") return cookieLocale;
  // Korean is the default for everyone; English only after the visitor picks EN (saved in the cookie).
  return "ko";
}
