// Lets inquiry mail reach an artist without a service account key. The artist's
// own session seals their verified address; only this server can open it, so the
// public page can carry it without showing it. The account id is bound into the
// seal, so a copy on someone else's page does not open.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const version = "v1";
const keyFrom = (secret: string) => createHash("sha256").update(`uau-inquiry-address:${secret}`).digest();

export function sealAddress(email: string, uid: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  cipher.setAAD(Buffer.from(uid));
  const body = Buffer.concat([cipher.update(email, "utf8"), cipher.final()]);
  return `${version}.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

/** Null for anything missing, altered, sealed for another account or with another key. */
export function openAddress(sealed: unknown, uid: string, secret: string | undefined): string | null {
  if (typeof sealed !== "string" || !secret || sealed.length > 1000 || !sealed.startsWith(`${version}.`)) return null;
  try {
    const raw = Buffer.from(sealed.slice(version.length + 1), "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(uid));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8") || null;
  } catch { return null; }
}
