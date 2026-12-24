// Orbs the site pays by itself, with no person pressing a button. Each reason has one
// fixed amount and one fixed ledger entry per artist. The same table is written in
// firestore.rules (payoutAmounts); change both together.
export const payoutAmounts = { join_import: 3 } as const;
export type PayoutReason = keyof typeof payoutAmounts;

export const payoutEntryId = (reason: PayoutReason, uid: string) => `${reason}_${uid}`;

/** paid: added just now. already: this artist had it before. waiting: not possible yet; press again or let UNFRAME pay. */
export type PayoutResult = "paid" | "already" | "waiting";

/**
 * rules: switched on, but the new Firestore rules are not live yet. unavailable: the server secret is missing.
 * old: an account from an earlier secret is still registered, so it should be replaced or switched off.
 */
export type PayoutState = "off" | "old" | "rules" | "on" | "unavailable";
