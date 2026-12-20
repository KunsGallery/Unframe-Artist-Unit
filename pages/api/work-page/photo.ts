import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { readRecord } from "../../../app/server/user-firestore";
import { confirmedWork, workPhoto } from "../../../app/server/work-page-source";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
export const config = { maxDuration: 20, api: { bodyParser: { sizeLimit: "2kb" }, responseLimit: "5mb" } };

/** The photo of a confirmed work, from this site's address so the browser may draw with it. Firestore rules decide who can read the work. */
export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).end(); }
  const token = request.headers.authorization?.startsWith("Bearer ") ? request.headers.authorization.slice(7) : "";
  try { await verifyFirebaseIdToken(token, projectId); } catch { return response.status(401).end(); }
  try {
    const source = await confirmedWork(token, request.body?.ownerUid, request.body?.workId, readRecord);
    if (!source) return response.status(409).end();
    const photo = await workPhoto(source.work, source.decision.ownerUid, 4_200_000, ["imageUrl", "displayImageUrl", "thumbnailImageUrl"]);
    if (!photo) return response.status(422).end();
    response.setHeader("Content-Type", photo.type);
    return response.status(200).send(photo.bytes);
  } catch { return response.status(503).end(); }
}
