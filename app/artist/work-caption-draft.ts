import type { ArtistSiteWork } from "../profile";
import { formatWorkSize } from "./artist-intake";

export const captionDraftMax = 480;
export type CaptionTarget = { id: string; title: string; image: string; before: string };
export type CaptionDraftErrorCode = "caption-invalid" | "work-missing" | "work-changed" | "caption-changed" | "not-artist";

export class CaptionDraftError extends Error {
  constructor(public readonly code: CaptionDraftErrorCode) { super(code); }
}

const workImage = (work: ArtistSiteWork) => work.imageUrl || work.displayImageUrl || work.thumbnailImageUrl || "";

export function captionTarget(work: ArtistSiteWork): CaptionTarget {
  return { id: work.id, title: work.title, image: workImage(work), before: work.captionDraft || "" };
}

export function captionInput(work: ArtistSiteWork) {
  return {
    title: work.title.trim().slice(0, 120),
    details: [work.year, work.medium, formatWorkSize(work) || work.dimensions].filter(Boolean).join(" · ").slice(0, 160),
    notes: "",
  };
}

export function listCaptionWorks(works: ArtistSiteWork[] = []) {
  const ids = new Map<string, number>();
  for (const work of works) if (work?.id) ids.set(work.id, (ids.get(work.id) || 0) + 1);
  return works.filter((work) => work?.id && ids.get(work.id) === 1 && work.title?.trim());
}

export function revisePrivateWorkCaption(works: ArtistSiteWork[], expected: CaptionTarget, text: string) {
  const caption = text.trim();
  if (!caption || caption.length > captionDraftMax) throw new CaptionDraftError("caption-invalid");
  const matches = works.filter((work) => work?.id === expected.id);
  if (matches.length !== 1) throw new CaptionDraftError("work-missing");
  const current = captionTarget(matches[0]);
  if (current.title !== expected.title || current.image !== expected.image) throw new CaptionDraftError("work-changed");
  if (current.before !== expected.before) throw new CaptionDraftError("caption-changed");
  return works.map((work) => work.id === expected.id ? { ...work, captionDraft: caption } : work);
}

// Profiles and the start wizard can save the whole list from an older tab.
// Their ordinary work editor never edits private drafts; preserve the latest
// draft by stable ID unless that item has become a different work.
export function preservePrivateWorkCaptions(next: ArtistSiteWork[], previous: ArtistSiteWork[] = []) {
  const previousById = new Map(listCaptionWorks(Array.isArray(previous) ? previous : []).map((work) => [work.id, work]));
  return next.map(({ captionDraft: _draft, ...work }) => {
    const old = previousById.get(work.id);
    const same = old && (old.title === work.title || workImage(old) === workImage(work));
    return same && old.captionDraft ? { ...work, captionDraft: old.captionDraft } : work;
  });
}

// Drops every private per-work field: caption draft, price and store request.
export function omitPrivateWorkCaptions(works: ArtistSiteWork[] = []) {
  return works.map(({ captionDraft: _draft, salePrice: _price, saleRequested: _requested, ...work }) => work);
}

export function captionAlternatives(text: string) {
  const combined = text.trim();
  const startA = /^#{0,4}\s*(?:\*\*)?A[.)：:]\s*/im.exec(combined);
  const startB = /^#{0,4}\s*(?:\*\*)?B[.)：:]\s*/im.exec(combined);
  const clean = (value: string) => {
    const lines = value.trim().split(/\n+/);
    if (lines.length > 1 && /^(?:\*\*)?(?:전시\s*캡션|온라인\s*소개)(?:용)?(?:\s*[\d~–\-]+\s*문장)?\s*[:：]?(?:\*\*)?\s*$/.test(lines[0])) lines.shift();
    return lines.join("\n").trim();
  };
  if (startA && startB && startB.index > startA.index) {
    const a = clean(combined.slice(startA.index + startA[0].length, startB.index));
    const b = clean(combined.slice(startB.index + startB[0].length));
    if (a && b) return [a, b];
  }
  return combined ? [combined] : [];
}
