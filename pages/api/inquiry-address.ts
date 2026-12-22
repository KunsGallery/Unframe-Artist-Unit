import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../app/server/firebase-token";
import { patchRecord, readRecord } from "../../app/server/user-firestore";
import { openAddress, sealAddress } from "../../app/server/inquiry-address";
import { handleInquiryAddress, type InquiryAddressResult } from "../../app/server/inquiry-address-handler";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";

export default async function handler(request: NextApiRequest, response: NextApiResponse<InquiryAddressResult["body"]>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).json({ error: "failed" }); }
  const authorization = request.headers.authorization;
  const secret = process.env.RESEND_API_KEY || "";
  try {
    const result = await handleInquiryAddress(authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined, {
      verifyToken: (token) => verifyFirebaseIdToken(token, projectId),
      readRecord: async (token, collection, id) => (await readRecord(token, collection, id))?.data ?? null,
      writeAddress: (token, slug, sealed) => patchRecord(token, "public_profiles", slug, { inquiryMail: sealed }),
      open: (sealed, uid) => openAddress(sealed, uid, secret),
      seal: (email, uid) => sealAddress(email, uid, secret),
      configured: Boolean(secret && process.env.INQUIRY_EMAIL_FROM),
    });
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Inquiry address could not be kept:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "failed" });
  }
}
