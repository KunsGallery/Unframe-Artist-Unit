// Invites. A new account that signs up through a member's invite link, or with a
// campaign code from UNFRAME, gets 30 days of member tools with no automatic payment.
// The crest beside the name and gallery feedback stay with paid members. The inviter
// gets 5 Orbs, paid automatically, for each invited artist who publishes a page with at
// least 3 works, up to 20 people. Keep the numbers in step with firestore.rules.

export const inviteRules = { trialDays: 30, referralOrbs: 5, referralCap: 20, newAccountDays: 14, requiredWorks: 3 } as const;

export type Invite = {
  inviteeUid: string;
  inviteeName: string;
  via: "referral" | "code";
  referrerUid: string;
  referrerSlug: string;
  code: string;
  trialEndsAt: Date | null;
  rewarded: boolean;
  createdAt: Date | null;
};

/** The ledger entry for one invited artist, so the same friend can never pay twice. */
export const referralEntryId = (referrerUid: string, inviteeUid: string) => `referral_${referrerUid}_${inviteeUid}`;

/** paid: added now. already: paid before. not-ready: no public page with 3 works yet. cap: 20 people reached.
 *  waiting: automatic payment is off or failed; it is tried again next time. none: no such invite for this account. */
export type ReferralResult = "paid" | "already" | "not-ready" | "cap" | "waiting" | "none";

export type InviteCode = { code: string; label: string; active: boolean; maxUses: number; uses: number; endsOn: string };

export const normalizeCode = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24);
export const validCode = (value: string) => /^[A-Z0-9][A-Z0-9-]{3,22}[A-Z0-9]$/.test(value);

export function trialActive(invite: Pick<Invite, "trialEndsAt"> | null | undefined, now = new Date()) {
  return Boolean(invite?.trialEndsAt && invite.trialEndsAt.getTime() > now.getTime());
}

export function daysLeft(invite: Pick<Invite, "trialEndsAt"> | null | undefined, now = new Date()) {
  if (!invite?.trialEndsAt) return 0;
  return Math.max(0, Math.ceil((invite.trialEndsAt.getTime() - now.getTime()) / 86400000));
}

/** Accounts can use an invite only in their first two weeks. */
export function canRedeem(accountCreatedAt: Date | null, now = new Date()) {
  if (!accountCreatedAt) return false;
  const age = now.getTime() - accountCreatedAt.getTime();
  return age >= -60000 && age <= inviteRules.newAccountDays * 86400000;
}

/** An invited artist counts once their public page is up with at least 3 works. */
export function rewardReady(page: { published?: boolean; ownerUid?: string; siteWorks?: unknown[] } | null | undefined, inviteeUid: string) {
  return Boolean(page && page.published === true && page.ownerUid === inviteeUid && Array.isArray(page.siteWorks) && page.siteWorks.length >= inviteRules.requiredWorks);
}

export function codeOpen(code: InviteCode | null, today: string) {
  return Boolean(code && code.active && code.uses < code.maxUses && (!code.endsOn || today <= code.endsOn));
}

export const kstToday = (now = new Date()) => new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
