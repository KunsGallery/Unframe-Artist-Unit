import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { ownsViewingArtistProfile, privateMediaSettings, saveRoomImage, sniffRoomImage } from "../../../app/server/viewing-room-media";
import { MAX_ROOM_IMAGE_BYTES, ROOM_IMAGE_MIME } from "../../../app/viewing/viewing-room-model";

export const config = { api: { bodyParser: false } };

async function readBytes(req: NextApiRequest) {
  const rawLength = req.headers["content-length"];
  const length = rawLength === undefined ? null : Number(rawLength);
  if (length !== null && (!Number.isSafeInteger(length) || length <= 0 || length > MAX_ROOM_IMAGE_BYTES)) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part);
    size += chunk.length;
    if (size > MAX_ROOM_IMAGE_BYTES || (length !== null && size > length)) return null;
    chunks.push(chunk);
  }
  return size > 0 && (length === null || size === length) ? Buffer.concat(chunks) : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  const settings = privateMediaSettings();
  if (req.method === "GET") return res.status(200).json({ available: !!settings, maxBytes: MAX_ROOM_IMAGE_BYTES });
  if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return res.status(405).end(); }
  if (!settings) return res.status(503).json({ error: "private-storage-unavailable" });
  const token = req.headers.authorization;
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!token?.startsWith("Bearer ") || !project) return res.status(401).json({ error: "sign-in-required" });
  const idToken = token.slice(7);
  let uid: string;
  try { ({ uid } = await verifyFirebaseIdToken(idToken, project)); }
  catch { return res.status(401).json({ error: "sign-in-required" }); }
  if (!await ownsViewingArtistProfile(req.query.artist, uid, idToken)) return res.status(403).json({ error: "artist-profile-required" });
  try {
    const bytes = await readBytes(req);
    if (!bytes) return res.status(413).json({ error: "image-too-large" });
    const extension = sniffRoomImage(bytes);
    if (!extension || ROOM_IMAGE_MIME[extension] !== req.headers["content-type"]) return res.status(415).json({ error: "unsupported-image" });
    const key = await saveRoomImage(settings, uid, bytes, extension);
    return res.status(201).json({ key });
  } catch { return res.status(503).json({ error: "private-storage-unavailable" }); }
}
