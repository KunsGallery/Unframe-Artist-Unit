import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { askJoin } from "../../../app/server/join-import";

export const config = { api: { bodyParser: { sizeLimit: "2kb" } }, maxDuration: 15 };

const actions = ["preview", "complete", "list"];
const known = ["sign-in", "admin", "no-google", "no-account", "no-data"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const idToken = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const action = req.body?.action;
  if (!actions.includes(action)) return res.status(400).json({ code: "action" });
  try { await verifyFirebaseIdToken(idToken, "unframe-uau"); } catch { return res.status(401).json({ code: "sign-in" }); }
  try {
    const { status, body } = await askJoin(idToken, { action });
    if (status === 200) return res.status(200).json(body);
    const code = String(body.code || "");
    return res.status(status === 429 ? 429 : known.includes(code) ? status : 502).json({ code: status === 429 ? "busy" : known.includes(code) ? code : "failed" });
  } catch (error) {
    console.error("join import failed:", error instanceof Error ? error.message : "unknown");
    return res.status(502).json({ code: "failed" });
  }
}
