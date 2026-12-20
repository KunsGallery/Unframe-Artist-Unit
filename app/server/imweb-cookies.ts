// Short-lived, server-only cookies for one Imweb sign-in round trip.
export const imwebCookies = { state: "uau_imweb_state", code: "uau_imweb_code" } as const;

export function imwebCookie(name: keyof typeof imwebCookies, value: string) {
  return `${imwebCookies[name]}=${encodeURIComponent(value)}; Path=/api/imweb; Max-Age=${value ? 600 : 0}; HttpOnly; Secure; SameSite=Lax`;
}

/** Where the Imweb redirect goes next. The code never reaches the page address. */
export function readCallback(query: Record<string, unknown>, savedState: string | undefined): { ok: true; code: string } | { ok: false; reason: "state" | "denied" } {
  const { code, state } = query;
  if (!savedState || state !== savedState) return { ok: false, reason: "state" };
  return typeof code === "string" && code ? { ok: true, code } : { ok: false, reason: "denied" };
}
