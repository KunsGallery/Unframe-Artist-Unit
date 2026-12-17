"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase-client";
import { tx, type Locale } from "../i18n-shared";
import { useCommunityAccess } from "../community/community-client";

export type Loose = Record<string, unknown>;

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value && "toDate" in value && typeof (value as { toDate: unknown }).toDate === "function") return (value as { toDate: () => Date }).toDate();
  if (typeof value === "string" || typeof value === "number") { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }
  return null;
}

export const str = (value: unknown) => (typeof value === "string" ? value : "");

export type Challenge = { month: string; theme: string; prompt: string; status: "open" | "closed" | "drawn" | string; editorAward?: AwardEntry | null };
export type AwardEntry = { entryId: string; uid: string; name: string; slug: string; title: string; imageUrl: string };

export type ChallengeEntry = {
  id: string; month: string; uid: string; authorName: string; authorSlug: string;
  title: string; note: string; year: string; medium: string;
  imageUrl: string; displayImageUrl?: string; thumbnailImageUrl?: string;
  hidden: boolean; createdAt: Date | null;
};

export type StudioPost = {
  id: string; uid: string; authorName: string; authorSlug: string;
  title: string; note: string; videoUrl: string; coverUrl: string; photos: string[];
  hidden: boolean; createdAt: Date | null;
};

export type DrawWinner = { uid: string; name: string; slug: string; title: string; imageUrl: string; thumbnailUrl?: string; video?: boolean; postId?: string; entryId?: string };
export type Draw = { id: string; kind: "challenge" | "studio"; period: string; theme?: string; winners: DrawWinner[]; poolSize: number; restedCount: number; filledFromRested: boolean; confirmedAt: Date | null; noticePostId?: string };

export function readChallenge(id: string, data: Loose): Challenge {
  const award = data.editorAward as Loose | undefined;
  return {
    month: str(data.month) || id, theme: str(data.theme), prompt: str(data.prompt), status: str(data.status) || "closed",
    editorAward: award && str(award.entryId) ? { entryId: str(award.entryId), uid: str(award.uid), name: str(award.name), slug: str(award.slug), title: str(award.title), imageUrl: str(award.imageUrl) } : null,
  };
}

export function readEntry(id: string, data: Loose): ChallengeEntry {
  return {
    id, month: str(data.month), uid: str(data.uid), authorName: str(data.authorName), authorSlug: str(data.authorSlug),
    title: str(data.title), note: str(data.note), year: str(data.year), medium: str(data.medium),
    imageUrl: str(data.imageUrl), displayImageUrl: str(data.displayImageUrl), thumbnailImageUrl: str(data.thumbnailImageUrl),
    hidden: data.hidden === true, createdAt: toDate(data.createdAt),
  };
}

export function readStudio(id: string, data: Loose): StudioPost {
  return {
    id, uid: str(data.uid), authorName: str(data.authorName), authorSlug: str(data.authorSlug),
    title: str(data.title), note: str(data.note), videoUrl: str(data.videoUrl), coverUrl: str(data.coverUrl),
    photos: Array.isArray(data.photos) ? (data.photos as unknown[]).filter((item): item is string => typeof item === "string") : [],
    hidden: data.hidden === true, createdAt: toDate(data.createdAt),
  };
}

export function readDraw(id: string, data: Loose): Draw {
  const winners = Array.isArray(data.winners) ? (data.winners as Loose[]).map((winner) => ({
    uid: str(winner.uid), name: str(winner.name), slug: str(winner.slug), title: str(winner.title), imageUrl: str(winner.imageUrl),
    thumbnailUrl: str(winner.thumbnailUrl), video: winner.video === true, postId: str(winner.postId), entryId: str(winner.entryId),
  })) : [];
  return {
    id, kind: data.kind === "studio" ? "studio" : "challenge", period: str(data.period), theme: str(data.theme), winners,
    poolSize: Number(data.poolSize) || 0, restedCount: Number(data.restedCount) || 0, filledFromRested: data.filledFromRested === true,
    confirmedAt: toDate(data.confirmedAt), noticePostId: str(data.noticePostId),
  };
}

/** Who is looking: anyone may look, reviewed artists may take part, community admins run the draws. */
export function useProgramViewer() {
  const access = useCommunityAccess();
  return { ...access, canJoin: access.canWrite && Boolean(access.authorName) && Boolean(access.authorSlug) };
}

/** One document, live. */
export function useDocument<T>(path: [string, string] | null, read: (id: string, data: Loose) => T) {
  const [state, setState] = useState<{ value: T | null; ready: boolean }>({ value: null, ready: false });
  const key = path ? path.join("/") : "";
  useEffect(() => {
    if (!db || !path) { setState({ value: null, ready: true }); return; }
    return onSnapshot(doc(db, path[0], path[1]), (snapshot) => setState({ value: snapshot.exists() ? read(snapshot.id, snapshot.data() as Loose) : null, ready: true }), () => setState({ value: null, ready: true }));
    // The path is keyed by its string form; the reader is a stable module function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

/** The two programs share a header with a switch between them. */
export function ProgramsTabs({ active, locale }: { active: "challenge" | "studio"; locale: Locale }) {
  return <nav className="programs-tabs" aria-label={tx(locale, "Programs", "프로그램")}>
    <Link href="/challenge" aria-current={active === "challenge" ? "page" : undefined}>{tx(locale, "Theme challenge", "테마 챌린지")}<small>{tx(locale, "Monthly", "매달")}</small></Link>
    <Link href="/open-studio" aria-current={active === "studio" ? "page" : undefined}>{tx(locale, "Open studio", "오픈 스튜디오")}<small>{tx(locale, "Weekly", "매주")}</small></Link>
  </nav>;
}

/** The round red mark beside a drawn artist. */
export function DrawnMark({ label }: { label: string }) {
  return <span className="programs-drawn">{label}</span>;
}

export function errorText(locale: Locale, error: unknown) {
  const code = error instanceof Error ? error.message : "";
  const map: Record<string, [string, string]> = {
    title: ["Add a title (up to 80 characters).", "제목을 80자 안으로 적어 주세요."],
    note: ["The note can be up to 1,000 characters.", "메모는 1,000자까지 쓸 수 있어요."],
    year: ["Write the year as four digits.", "연도는 숫자 네 자리로 적어 주세요."],
    medium: ["The medium can be up to 80 characters.", "재료는 80자까지 쓸 수 있어요."],
    image: ["Upload an image of the work first.", "작품 이미지를 먼저 올려 주세요."],
    media: ["Add a process video, or three process photos or more.", "작업 영상 하나, 또는 과정 사진 3장 이상을 올려 주세요."],
    photos: ["Up to eight photos.", "사진은 8장까지 올릴 수 있어요."],
  };
  if (map[code]) return tx(locale, map[code][0], map[code][1]);
  if (/permission|insufficient/i.test(code)) return tx(locale, "This couldn't be saved. Check that this month's challenge is still open and your profile has passed review.", "저장하지 못했어요. 챌린지가 아직 열려 있는지, 프로필 심사가 끝났는지 확인해 주세요.");
  return code || tx(locale, "Something went wrong. Please try again.", "문제가 생겼어요. 다시 시도해 주세요.");
}

const vermilion = "#b23a22";
const paper = "#f4f0e8";

/** A round red stamp, in the family of the editor pick: DRAWN for the draw, AWARD for the editor's award. */
export function ProgramStamp({ word, line, size = 64, label }: { word: string; line: string; size?: number; label: string }) {
  return <svg className="program-stamp" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label}>
    <title>{label}</title>
    <circle cx="24" cy="24" r="22.5" fill={vermilion} />
    <circle cx="24" cy="24" r="19" fill="none" stroke={paper} strokeWidth="1" />
    <text x="24" y="24" textAnchor="middle" fontSize={word.length > 5 ? 7.4 : 9} fill={paper} fontFamily="'Libre Baskerville', Georgia, serif" letterSpacing=".4">{word}</text>
    <path d="M14 27.5h20" stroke={paper} strokeWidth=".7" />
    <text x="24" y="34.5" textAnchor="middle" fontSize="5.4" fill={paper} fontFamily="'Noto Sans KR', sans-serif">{line}</text>
  </svg>;
}

/** A fair order for a visit: shuffled once, so no entry always sits first. */
export function shuffledOnce<T extends { id: string }>(items: T[], seed: number) {
  const score = (id: string) => { let hash = seed; for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 2654435761) >>> 0; return hash; };
  return [...items].sort((a, b) => score(a.id) - score(b.id));
}
