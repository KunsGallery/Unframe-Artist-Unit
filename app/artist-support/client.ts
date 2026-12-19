import type { User } from "firebase/auth";

export class SupportError extends Error {
  constructor(public readonly code: string) { super(code); }
}
type Input = Record<string, string | boolean | number>;
export async function supportApi<T>(view: string, user?: User | null, input?: Input, eventId?: string): Promise<T> {
  const query = new URLSearchParams({ view, ...(eventId ? { eventId } : {}) });
  const token = user ? await user.getIdToken() : "";
  const response = await fetch("/api/artist-support?" + query, {
    cache: "no-store", headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(input ? { "content-type": "application/json" } : {}) },
    ...(input ? { method: "POST", body: JSON.stringify(input) } : {}),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new SupportError(body.code || "unavailable");
  return body as T;
}

type T = (ko: string, en: string) => string;
export function supportError(error: unknown, t: T) {
  const code = error instanceof SupportError ? error.code : "unavailable";
  const messages: Record<string, [string, string]> = {
    signin: ["로그인이 풀렸어요. 다시 로그인해 주세요.", "Please sign in again."],
    staff: ["담당 운영자만 열 수 있어요.", "Only authorized program staff can open this page."],
    free: ["유료 작가 멤버십의 혜택이에요.", "This is included in the paid artist membership."],
    inactive: ["현재 사용할 수 있는 멤버십 기간이 아니에요.", "Your membership is not active."],
    not_artist: ["작가 계정으로 신청할 수 있어요.", "Use an artist account to apply."],
    used: ["이번 6개월에 이미 피드백을 신청했어요.", "You already requested feedback in this six-month period."],
    applied: ["이미 신청한 오픈테이블이에요.", "You have already applied for this Open Table."],
    closed: ["지금은 이 오픈테이블 신청을 받지 않아요.", "This Open Table is not accepting applications."],
    dates: ["날짜를 확인해 주세요. 신청 마감은 행사 시작 전이어야 해요.", "Check the dates. Applications must close before the session."],
    fields: ["비어 있거나 길이 제한이 있는 항목을 확인해 주세요.", "Check the form for missing or overlong answers."],
    capacity: ["정원보다 더 많은 참가자를 선정할 수 없어요.", "This decision would exceed capacity."],
    not_pending: ["이 요청은 이미 처리됐거나 더 이상 열리지 않아요.", "This request was already handled or is no longer available."],
    missing: ["항목을 찾지 못했어요. 목록을 새로 열어 주세요.", "This item no longer exists. Reload the list."],
    unavailable: ["지금은 연결이 되지 않아요. 잠시 뒤 다시 확인해 주세요.", "We couldn't connect. Check again in a moment."],
  };
  return t(...(messages[code] ?? messages.unavailable));
}
export function readableDate(iso: string, locale: "ko" | "en") {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul",
  }).format(date) + " KST";
}
