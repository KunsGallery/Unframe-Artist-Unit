import type { NextApiRequest, NextApiResponse } from "next";
import { readAdminRecord } from "../../../app/server/admin-record";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import * as imweb from "../../../app/server/imweb";
import { handleProduct, type ProductBody } from "../../../app/server/imweb-product-handler";
import { readRecord, removeRecord, writeRecord } from "../../../app/server/user-firestore";
import { confirmedWork } from "../../../app/server/work-page-source";
import { siteUrl } from "../../../app/site-url";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: "5mb" } } };

export default async function handler(request: NextApiRequest, response: NextApiResponse<ProductBody>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).json({ error: "bad_request" }); }
  const authorization = request.headers.authorization;
  try {
    const result = await handleProduct(authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined, request.body, {
      ...imweb,
      config: { clientId: process.env.IMWEB_CLIENT_ID?.trim(), clientSecret: process.env.IMWEB_CLIENT_SECRET?.trim(), redirectUri: `${siteUrl}/api/imweb/callback` },
      now: Date.now,
      verifyToken: (token) => verifyFirebaseIdToken(token, projectId),
      readAdmin: readAdminRecord,
      readWork: (token, ownerUid, workId) => confirmedWork(token, ownerUid, workId, readRecord),
      readPage: (token, id) => readRecord(token, "work_pages", id),
      readProduct: (token, id) => readRecord(token, "store_products", id),
      writeProduct: (token, id, data, expected) => writeRecord(token, "store_products", id, data, expected),
      removeProduct: (token, id) => removeRecord(token, "store_products", id),
    });
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Imweb product failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "imweb" });
  }
}
