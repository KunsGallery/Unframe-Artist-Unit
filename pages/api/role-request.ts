import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../app/server/firebase-token";
import { readRecord } from "../../app/server/user-firestore";
import { sendEmail } from "../../app/server/resend";
import { buildRoleRequestMail } from "../../app/server/inquiry-email";
import { handleRoleRequest, type RoleRequestResult } from "../../app/server/role-request-handler";
import { roleNameKo } from "../../app/account-types";
import { siteUrl } from "../../app/site-url";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";

export default async function handler(request: NextApiRequest, response: NextApiResponse<RoleRequestResult["body"]>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).json({ error: "failed" }); }
  const authorization = request.headers.authorization;
  try {
    const result = await handleRoleRequest(authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined, {
      verifyToken: (token) => verifyFirebaseIdToken(token, projectId),
      readUser: async (token, uid) => (await readRecord(token, "users", uid))?.data ?? null,
      send: sendEmail,
      buildMail: buildRoleRequestMail,
      roleName: roleNameKo,
      now: () => Date.now(),
      config: { from: process.env.INQUIRY_EMAIL_FROM, to: process.env.INQUIRY_COPY_EMAIL || undefined, siteUrl, hasApiKey: Boolean(process.env.RESEND_API_KEY) },
    });
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Role request notice failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "failed" });
  }
}
