import { decode, type Value } from "./public-firestore";
import { readUnframeCall, type UnframeCall } from "../unframe-calls/model";

// Open calls are public on join.unframe.kr, which keeps them in its own Firebase
// project. This is an anonymous read of that one list: no key, no applicant data.
const source = "https://firestore.googleapis.com/v1/projects/unframe-join/databases/(default)/documents/artifacts/unframe-join/public/data/openCalls";
const fields = ["title", "subtitle", "introText", "posterUrl", "status", "isVisible", "applicationStartAt", "applicationEndAt", "announcementAt", "createdAt"];

type Row = { name?: string; fields?: Record<string, Value> };

/** Throws when the list can't be read, so the caller can keep what it had. */
export async function readUnframeCalls(fetcher: typeof fetch = fetch): Promise<UnframeCall[]> {
  const query = new URLSearchParams([["pageSize", "100"], ...fields.map((field) => ["mask.fieldPaths", field])]);
  const response = await fetcher(`${source}?${query}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`Open calls could not be read (${response.status}).`);
  const { documents = [] } = await response.json() as { documents?: Row[] };
  const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  // PREVIEW ONLY: a made-up open call, so the open state can be looked at. Never merge this branch.
  const example: UnframeCall = { id: "example-call", title: "예시 공고 · 봄 단체전 참여 작가 모집", subtitle: "화면 확인용으로 넣은 예시예요. 실제 공고의 부제목이 여기에 그대로 나와요.", summary: "", posterUrl: "/preview/example-poster.svg", opensAt: at(-4), closesAt: at(12), announcesAt: at(19), closedEarly: false, createdAt: at(-5) };
  return [example, ...documents.flatMap((row) => {
    const data = Object.fromEntries(Object.entries(row.fields || {}).map(([key, value]) => [key, decode(value)]));
    const call = readUnframeCall({ ...data, id: decodeURIComponent(row.name?.split("/").pop() || "") });
    return call ? [call] : [];
  })];
}
