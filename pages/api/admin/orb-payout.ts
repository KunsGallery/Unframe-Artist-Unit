import type { NextApiRequest, NextApiResponse } from "next";
import type { PayoutState } from "../../../app/orb-payout/model";
import { readAdminRecord } from "../../../app/server/admin-record";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { payoutState, startPayout, stopPayout } from "../../../app/server/orb-payout";

export const config = { api: { bodyParser: { sizeLimit: "1kb" } }, maxDuration: 20 };

const actions: Record<string, (token: string) => Promise<PayoutState>> = { status: payoutState, start: startPayout, stop: stopPayout };

/** Super admins only. Nothing about the payout account itself is ever returned. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const name = String(req.body?.action || "");
  const action = Object.prototype.hasOwnProperty.call(actions, name) ? actions[name] : null;
  if (!action) return res.status(400).json({ code: "action" });
  let uid = "";
  try { uid = (await verifyFirebaseIdToken(token, "unframe-uau")).uid; } catch { return res.status(401).json({ code: "sign-in" }); }
  try {
    const admin = await readAdminRecord(token, uid);
    if (admin?.active !== true || admin.role !== "super_admin") return res.status(403).json({ code: "admin" });
    return res.status(200).json({ state: await action(token) });
  } catch (error) {
    console.error("orb payout setup:", error instanceof Error ? error.message : "unknown");
    return res.status(502).json({ code: "failed" });
  }
}
