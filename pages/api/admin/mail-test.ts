import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { readAdminRecord } from "../../../app/server/admin-record";
import { sendEmail } from "../../../app/server/resend";
import { buildArtistMail, buildTeamMail, buildRequesterMail, buildRoleRequestMail } from "../../../app/server/inquiry-email";
import { handleMailTest, type MailTestResult } from "../../../app/server/mail-test-handler";
import { readNowShowing } from "../../../app/server/read-now-showing";
import { mailTestScenarios } from "../../../app/mail-test-scenarios";
import { inquiryPurposes } from "../../../app/inquiry-purposes";
import { siteUrl } from "../../../app/site-url";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";

export default async function handler(request: NextApiRequest, response: NextApiResponse<MailTestResult["body"]>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "This action is not available." });
  }
  const authorization = request.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : undefined;
  try {
    const result = await handleMailTest(token, request.body, {
      verifyToken: (idToken) => verifyFirebaseIdToken(idToken, projectId),
      readAdmin: readAdminRecord,
      send: sendEmail,
      buildTeamMail,
      buildArtistMail,
      buildRoleRequestMail,
      buildRequesterMail,
      readNowShowing,
      scenarios: mailTestScenarios,
      purposes: inquiryPurposes,
      config: { from: process.env.INQUIRY_EMAIL_FROM || undefined, to: process.env.INQUIRY_COPY_EMAIL || undefined, siteUrl, hasApiKey: Boolean(process.env.RESEND_API_KEY) },
    });
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Test mail failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "The test mail could not be sent. Please try again shortly." });
  }
}
