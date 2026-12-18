import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { loadRoomImage, ownerOwnsPrivateKey, privateMediaSettings, readActiveRoomAnonymous } from "../../../app/server/viewing-room-media";
import { ROOM_IMAGE_MIME, guestRoomAsset, roomSafeId } from "../../../app/viewing/viewing-room-model";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Netlify-CDN-Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).end(); }
  const settings = privateMediaSettings();
  if (!settings) return res.status(404).end();
  try {
    const { room, work, own } = req.query;
    let asset;
    if (typeof own === "string" && room === undefined && work === undefined) {
      const token = req.headers.authorization;
      const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      if (!token?.startsWith("Bearer ") || !project) return res.status(404).end();
      const { uid } = await verifyFirebaseIdToken(token.slice(7), project);
      asset = ownerOwnsPrivateKey(uid, own);
    } else if (own === undefined && roomSafeId(room) && roomSafeId(work)) {
      const reference = guestRoomAsset(await readActiveRoomAnonymous(room), work);
      asset = reference && ownerOwnsPrivateKey(reference.ownerUid, reference.key);
    }
    if (!asset) return res.status(404).end();
    const bytes = await loadRoomImage(settings, asset.key, asset.extension);
    if (!bytes) return res.status(404).end();
    res.setHeader("Content-Type", ROOM_IMAGE_MIME[asset.extension]);
    res.setHeader("Content-Length", String(bytes.length));
    return res.status(200).send(bytes);
  } catch { return res.status(404).end(); }
}
