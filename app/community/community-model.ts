// Artist community: who may read and write, the boards, and the small rules
// the pages and firestore.rules share. Kept free of Firebase imports so the
// node tests can load it directly.
import { activeSealTier } from "../membership-seal";

export type CommunityBoard = "note" | "ask" | "critique" | "poll" | "chance" | "notice";

export const communityBoards: { id: CommunityBoard; en: string; ko: string; noteEn: string; noteKo: string }[] = [
  { id: "note", en: "Studio notes", ko: "작업 노트", noteEn: "What you are making this week, and how.", noteKo: "이번 주 작업과 그 과정을 나눠요." },
  { id: "ask", en: "Questions", ko: "묻고 답하기", noteEn: "Materials, framing, pricing, applications.", noteKo: "재료, 액자, 가격, 지원서까지 물어보세요." },
  { id: "critique", en: "Critique", ko: "크리틱", noteEn: "Share a work and ask for an honest read.", noteKo: "작품을 올리고 솔직한 의견을 받아요." },
  { id: "poll", en: "Polls", ko: "투표", noteEn: "Ask the crew to choose.", noteKo: "크루에게 골라 달라고 해요." },
  { id: "chance", en: "Open calls", ko: "기회·공모", noteEn: "Calls, residencies and shows worth sharing.", noteKo: "함께 보면 좋을 공모, 레지던시, 전시." },
  { id: "notice", en: "From U.A.U", ko: "운영 공지", noteEn: "Notices from the U.A.U team.", noteKo: "U.A.U 운영진의 공지." },
];

export const communityLimits = { title: 120, body: 8000, comment: 2000, pollMin: 2, pollMax: 4, pollOption: 60, reportsToHide: 3 } as const;

export type CommunityViewer = { accountType?: string; verificationStatus?: string } | null | undefined;

export function isCommunityBoard(value: unknown): value is CommunityBoard {
  return typeof value === "string" && communityBoards.some((board) => board.id === value);
}

/** Artists only. Gallery, curator, collector and other accounts get no access. */
export function canReadCommunity(viewer: CommunityViewer, isAdmin = false) {
  return isAdmin || viewer?.accountType === "artist";
}

/** Writing needs the crew review to have passed. */
export function canWriteCommunity(viewer: CommunityViewer) {
  return viewer?.accountType === "artist" && viewer.verificationStatus === "approved";
}

export function canPostOnBoard(board: CommunityBoard, viewer: CommunityViewer, isAdmin = false) {
  if (board === "notice") return isAdmin;
  return canWriteCommunity(viewer);
}

export type PostDraft = { board: string; title: string; body: string; pollOptions?: string[] };

export function normalizePostDraft(draft: PostDraft): { board: CommunityBoard; title: string; body: string; pollOptions?: string[] } {
  if (!isCommunityBoard(draft.board)) throw new Error("board");
  const title = draft.title.trim();
  const body = draft.body.trim();
  if (!title || title.length > communityLimits.title) throw new Error("title");
  if (!body || body.length > communityLimits.body) throw new Error("body");
  if (draft.board !== "poll") return { board: draft.board, title, body };
  const options = (draft.pollOptions || []).map((option) => option.trim()).filter(Boolean);
  if (options.length < communityLimits.pollMin || options.length > communityLimits.pollMax) throw new Error("pollOptions");
  if (options.some((option) => option.length > communityLimits.pollOption)) throw new Error("pollOptions");
  if (new Set(options).size !== options.length) throw new Error("pollOptions");
  return { board: draft.board, title, body, pollOptions: options };
}

/** The one mark beside a name: crest for paid members, the u.a.u logo for reviewed free artists. */
export type NameMark = "founding" | "member" | "crew" | null;

export function nameMark(publicProfile: { membership?: unknown; verificationStatus?: unknown } | null | undefined, now = new Date()): NameMark {
  if (!publicProfile) return null;
  const tier = activeSealTier(publicProfile.membership, now);
  if (tier) return tier;
  return publicProfile.verificationStatus === "approved" ? "crew" : null;
}

/** A report adds one; at the threshold the item is hidden until an admin looks. */
export function afterReport(reportCount: number, hidden: boolean) {
  const next = reportCount + 1;
  return { reportCount: next, hidden: hidden || next >= communityLimits.reportsToHide };
}

export function tallyVotes(optionCount: number, votes: { option: number }[]) {
  const counts = Array.from({ length: optionCount }, () => 0);
  for (const vote of votes) if (Number.isInteger(vote.option) && vote.option >= 0 && vote.option < optionCount) counts[vote.option] += 1;
  return counts;
}

export const voteId = (postId: string, uid: string) => `${postId}_${uid}`;
export const reportId = (targetId: string, uid: string) => `${targetId}_${uid}`;

/**
 * Posts and comments written for the team are stored with this author name (the deployed Firestore rules check it)
 * and shown to readers as teamAuthorLabel.
 */
export const teamAuthorName = "UNFRAME";
export const teamAuthorLabel = "U.A.U";

export function isTeamAuthor(name: string, slug: string) {
  return name === teamAuthorName && !slug;
}
