"use client";
// PREVIEW ONLY: a made-up artist, so the import can be clicked through without signing in. Never merge this branch.
import type { User } from "firebase/auth";
import type { UauUserProfile } from "../profile";
import { readJoinFound, type FieldKey, type ImportOrbs, type JoinFound, type JoinWork } from "../join-import/model";
export type { ImportProblem } from "../join-import/client";
export { ImportError } from "../join-import/client";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const user = { uid: "example", providerData: [{ providerId: "google.com" }] } as unknown as User;
const profile = { accountType: "artist", artistIntake: { instagram: "example.studio" }, siteWorks: [{ id: "a", title: "예시 정원 3", year: "2025" }] } as unknown as UauUserProfile;
export const useAuth = () => ({ user: user as User | null, loading: false });
export const useUserProfile = (_uid?: string) => ({ profile: profile as UauUserProfile | null, loading: false });
export async function findJoinInfo(_user: User) {
  await wait(700);
  return readJoinFound({ profile: { realName: "한예시", birthYear: "1990", phone: "010-0000-0000", snsLink: "@example.studio" }, applications: [{ id: "x", englishName: "Example Han", otherLink: "https://example.com", artistStatement: "화면 확인용으로 지어낸 작가노트예요. 낮에 본 식물의 윤곽을 밤의 색으로 다시 그립니다. 빛이 사라진 뒤에 남는 모양을 오래 바라보고, 그 자리를 얇은 물감으로 여러 번 덮습니다.", works: [
    { index: 0, title: "예시 정원 1", material: "캔버스에 유채", year: "2026", size: "53 x 45.5 cm", previewUrl: "https://deploy-preview-9--uaunit.netlify.app/preview/work1.svg" },
    { index: 1, title: "예시 정원 2", material: "캔버스에 아크릴", year: "2026", size: "50 x 50 cm", previewUrl: "https://deploy-preview-9--uaunit.netlify.app/preview/work2.svg" },
    { index: 2, title: "예시 정원 3", material: "종이에 과슈", year: "2025", size: "65 x 50 cm", previewUrl: "https://deploy-preview-9--uaunit.netlify.app/preview/work3.svg" },
    { index: 3, title: "예시 정원 4", material: "패널에 혼합재료", year: "2026", size: "34 x 40 cm", previewUrl: "https://deploy-preview-9--uaunit.netlify.app/preview/work4.svg" }] }] });
}
export async function runImport(_user: User, _found: JoinFound, picked: FieldKey[], works: JoinWork[], onPhoto: (done: number) => void) {
  for (let index = 0; index < works.length; index += 1) { onPhoto(index); await wait(900); }
  onPhoto(works.length);
  return { count: picked.length + works.length, withoutPhoto: [] as string[] };
}
let presses = 0;
// The first try fails on purpose, so both endings can be seen.
export async function finishImport(_user: User): Promise<ImportOrbs> { await wait(300); presses += 1; return presses < 2 ? "waiting" : "paid"; }
