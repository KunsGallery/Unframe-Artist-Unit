import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../app/server/firebase-token";
import { payReferral } from "../../app/server/orb-payout";

export const config = { api: { bodyParser: { sizeLimit: "1kb" } }, maxDuration: 20 };

// The inviter or the invited artist asks; the server pays the inviter if the friend is ready.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const idToken = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const inviteeUid = typeof req.body?.inviteeUid === "string" ? req.body.inviteeUid : "";
  if (!/^[A-Za-z0-9]{6,128}$/.test(inviteeUid)) return res.status(400).json({ code: "invitee" });
  try { await verifyFirebaseIdToken(idToken, process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau"); } catch { return res.status(401).json({ code: "sign-in" }); }
  return res.status(200).json({ result: await payReferral(idToken, inviteeUid) });
}
