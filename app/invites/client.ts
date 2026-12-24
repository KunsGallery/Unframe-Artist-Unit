"use client";
// Asks the server to pay the inviter's 5 Orbs for one invited friend. Safe to repeat.
import type { User } from "firebase/auth";
import type { ReferralResult } from "./model";

export async function claimReferral(user: User, inviteeUid: string): Promise<ReferralResult> {
  try {
    const response = await fetch("/api/referral", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ inviteeUid }) });
    const body = await response.json().catch(() => ({})) as { result?: ReferralResult };
    return response.ok && body.result ? body.result : "waiting";
  } catch { return "waiting"; }
}
