import { randomBytes } from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { readAdminRecord } from "../../../app/server/admin-record";
import * as imweb from "../../../app/server/imweb";
import { handleImweb, type ImwebBody } from "../../../app/server/imweb-connection-handler";
import { imwebCookie, imwebCookies } from "../../../app/server/imweb-cookies";
import { siteUrl } from "../../../app/site-url";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";

export default async function handler(request: NextApiRequest, response: NextApiResponse<ImwebBody>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "bad_request" });
  }
  const authorization = request.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : undefined;
  try {
    const result = await handleImweb(token, request.body, { state: request.cookies[imwebCookies.state], code: request.cookies[imwebCookies.code] }, {
      ...imweb,
      verifyToken: (idToken) => verifyFirebaseIdToken(idToken, projectId),
      readAdmin: readAdminRecord,
      now: Date.now,
      newState: () => randomBytes(24).toString("base64url"),
      config: { clientId: process.env.IMWEB_CLIENT_ID?.trim(), clientSecret: process.env.IMWEB_CLIENT_SECRET?.trim(), redirectUri: `${siteUrl}/api/imweb/callback` },
    });
    if (result.state) response.setHeader("Set-Cookie", [imwebCookie("state", result.state), imwebCookie("code", "")]);
    if (result.clear) response.setHeader("Set-Cookie", [imwebCookie("state", ""), imwebCookie("code", "")]);
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Imweb connection failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "imweb" });
  }
}
