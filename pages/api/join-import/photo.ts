import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { askJoin, isJoinFile } from "../../../app/server/join-import";

// Hands the artist one of their own work photos, so the browser can save it the same
// way as a photo picked from the device. Larger files are left for the artist to add.
const photoLimit = 18 * 1024 * 1024;
const photoTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export const config = { api: { bodyParser: { sizeLimit: "2kb" }, responseLimit: false }, maxDuration: 26 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const idToken = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const { applicationId, index } = req.body || {};
  if (typeof applicationId !== "string" || !Number.isInteger(index)) return res.status(400).end();
  try { await verifyFirebaseIdToken(idToken, "unframe-uau"); } catch { return res.status(401).end(); }
  try {
    const { status, body } = await askJoin(idToken, { action: "photo", applicationId, index });
    if (status !== 200 || !isJoinFile(body.url)) return res.status(status === 200 ? 502 : status).end();
    const photo = await fetch(body.url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000) });
    if (!photo.ok || !photo.body) return res.status(404).end();
    const type = photo.headers.get("content-type")?.split(";")[0].toLowerCase() || "";
    const size = Number(photo.headers.get("content-length"));
    if (!photoTypes.includes(type) || !size || size > photoLimit) { await photo.body.cancel(); return res.status(photoTypes.includes(type) ? 413 : 415).end(); }
    res.setHeader("Content-Type", type);
    res.setHeader("Content-Length", size);
    await pipeline(Readable.fromWeb(photo.body as ReadableStream), res);
  } catch {
    if (!res.headersSent) return res.status(502).end();
    res.destroy();
  }
}
