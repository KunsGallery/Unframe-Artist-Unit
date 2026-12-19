import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { openArtistSupportStore } from "../../../app/server/artist-support-store";
import { readArtistSupport, SupportInputError, writeArtistSupport } from "../../../app/server/artist-support";

const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
export const config = { maxDuration: 26, api: { bodyParser: { sizeLimit: "12kb" } } };

async function authenticate(request: NextApiRequest) {
  if (!project) throw new Error("missing project");
  const header = request.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token.length > 16000) throw new Error("missing token");
  const local = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (project.startsWith("demo-") && process.env.FIRESTORE_EMULATOR_HOST && local && /^(localhost|127\.0\.0\.1):\d{1,5}$/.test(local)) {
    const check = await fetch(`http://${local}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=local-demo`, {
      method: "POST", headers: { "content-type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ idToken: token }), signal: AbortSignal.timeout(3000),
    });
    if (!check.ok) throw new Error("invalid emulator login");
    const row = await check.json() as { users?: { localId?: string }[] };
    if (!row.users?.[0]?.localId) throw new Error("invalid emulator identity");
    return row.users[0].localId;
  }
  return (await verifyFirebaseIdToken(token, project)).uid;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  const view = typeof req.query.view === "string" ? req.query.view : "tables";
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ code: "method" });
  }
  let uid = "";
  if (req.method === "POST" || view !== "tables") {
    try { uid = await authenticate(req); }
    catch { return res.status(401).json({ code: "signin" }); }
  }
  try {
    const store = await openArtistSupportStore();
    if (req.method === "GET") return res.status(200).json(await readArtistSupport(store, view, uid, req.query.eventId));
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.action !== "string") return res.status(400).json({ code: "fields" });
    return res.status(200).json(await writeArtistSupport(store, body.action, uid, body));
  } catch (error) {
    if (error instanceof SupportInputError) return res.status(error.status).json({ code: error.code });
    // Never log artist stories, feedback, applicant names, or transport credentials.
    return res.status(503).json({ code: "unavailable" });
  }
}
