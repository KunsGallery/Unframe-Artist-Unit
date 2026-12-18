import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { MAX_ROOM_IMAGE_BYTES, privateImageKey, readViewingRoom, roomSafeId, type RoomImageExtension } from "../viewing/viewing-room-model";
import { documentsUrl } from "./public-firestore";

export function privateMediaSettings(env: NodeJS.ProcessEnv = process.env) {
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  const bucket = env.R2_VIEWING_PRIVATE_BUCKET;
  const accessKeyId = env.R2_VIEWING_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_VIEWING_SECRET_ACCESS_KEY;
  const secret = env.R2_VIEWING_ENCRYPTION_KEY;
  if (!account || !/^[a-f0-9]{32}$/i.test(account) ||
      !bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || bucket === (env.R2_BUCKET_NAME || "uau-media") ||
      !accessKeyId || accessKeyId === env.R2_ACCESS_KEY_ID || !secretAccessKey || !secret ||
      !/^[A-Za-z0-9+/]{43}=$/.test(secret)) return null;
  const encryptionKey = Buffer.from(secret, "base64");
  if (encryptionKey.length !== 32) return null;
  return { account, bucket, accessKeyId, secretAccessKey, encryptionKey };
}
type Settings = NonNullable<ReturnType<typeof privateMediaSettings>>;

const PREFIX = Buffer.from("UAV1");
const nonceBytes = 12, tagBytes = 16;
const overhead = PREFIX.length + nonceBytes + tagBytes;
export const privateMediaOwnerHash = (uid: string) => createHash("sha256").update(uid).digest("hex");
export function ownerOwnsPrivateKey(uid: string, key: unknown) {
  const asset = privateImageKey(key);
  return asset && asset.ownerHash === privateMediaOwnerHash(uid) ? asset : null;
}
export function sniffRoomImage(bytes: Buffer): RoomImageExtension | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return "png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}
export function sealRoomImage(plain: Buffer, objectKey: string, encryptionKey: Buffer) {
  const nonce = randomBytes(nonceBytes);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, nonce);
  cipher.setAAD(Buffer.from(objectKey));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([PREFIX, nonce, cipher.getAuthTag(), encrypted]);
}
export function openRoomImage(sealed: Buffer, objectKey: string, encryptionKey: Buffer) {
  if (sealed.length <= overhead || sealed.length > MAX_ROOM_IMAGE_BYTES + overhead || !sealed.subarray(0, PREFIX.length).equals(PREFIX)) {
    throw new Error("Invalid room image.");
  }
  const nonceEnd = PREFIX.length + nonceBytes;
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, sealed.subarray(PREFIX.length, nonceEnd));
  decipher.setAAD(Buffer.from(objectKey));
  decipher.setAuthTag(sealed.subarray(nonceEnd, overhead));
  return Buffer.concat([decipher.update(sealed.subarray(overhead)), decipher.final()]);
}
function privateClient(settings: Settings) {
  return new S3Client({
    region: "auto", endpoint: `https://${settings.account}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
    maxAttempts: 1,
  });
}
export async function saveRoomImage(settings: Settings, uid: string, bytes: Buffer, extension: RoomImageExtension) {
  const key = `uau-viewing/${privateMediaOwnerHash(uid)}/${randomUUID()}.${extension}`;
  const sealed = sealRoomImage(bytes, key, settings.encryptionKey);
  const client = privateClient(settings);
  try {
    await client.send(new PutObjectCommand({
      Bucket: settings.bucket, Key: key, Body: sealed, ContentType: "application/octet-stream", CacheControl: "private, no-store",
    }), { abortSignal: AbortSignal.timeout(7000) });
    return key;
  } finally { client.destroy(); }
}

export async function loadRoomImage(settings: Settings, key: string, extension: RoomImageExtension) {
  const client = privateClient(settings);
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: settings.bucket, Key: key }), { abortSignal: AbortSignal.timeout(7000) });
    if (!object.Body || !object.ContentLength || object.ContentLength > MAX_ROOM_IMAGE_BYTES + overhead) return null;
    const sealed = Buffer.from(await object.Body.transformToByteArray());
    const plain = openRoomImage(sealed, key, settings.encryptionKey);
    return sniffRoomImage(plain) === extension ? plain : null;
  } finally { client.destroy(); }
}

type FireValue = { stringValue?: string; booleanValue?: boolean; arrayValue?: { values?: FireValue[] }; mapValue?: { fields?: Record<string, FireValue> } };
function decodeFields(value?: Record<string, FireValue>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value || {}).map(([key, entry]) => [key, decode(entry)]));
}
function decode(value: FireValue): unknown {
  if (typeof value.stringValue === "string") return value.stringValue;
  if (typeof value.booleanValue === "boolean") return value.booleanValue;
  if (value.arrayValue) return (value.arrayValue.values || []).map(decode);
  if (value.mapValue) return decodeFields(value.mapValue.fields);
  return null;
}
export async function ownsViewingArtistProfile(slug: unknown, uid: string, userIdToken: string) {
  const base = documentsUrl();
  if (!roomSafeId(slug) || !base || !uid || !userIdToken) return false;
  try {
    // Use the caller's Firebase token and the existing Firestore rules, never
    // Admin bypass. Ownership matches the rule for first invitation creation.
    const response = await fetch(`${base}/public_profiles/${encodeURIComponent(slug)}?mask.fieldPaths=ownerUid`, {
      headers: { Authorization: `Bearer ${userIdToken}` },
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const body = await response.json() as { fields?: Record<string, FireValue> };
    return body.fields?.ownerUid?.stringValue === uid;
  } catch { return false; }
}

export async function readActiveRoomAnonymous(roomId: string) {
  const base = documentsUrl();
  if (!roomSafeId(roomId) || !base) return null;
  // No admin credentials and no cache. The published-link Firestore rule
  // rejects closed rooms; recheck active on the response as well.
  try {
    const response = await fetch(`${base}/private_viewing_rooms/${encodeURIComponent(roomId)}`, {
      cache: "no-store", signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return null;
    const body = await response.json() as { fields?: Record<string, FireValue> };
    const room = readViewingRoom(roomId, decodeFields(body.fields));
    return room?.active === true ? room : null;
  } catch { return null; }
}
