import type { NextApiRequest, NextApiResponse } from "next";
import { imwebCookie, imwebCookies, readCallback } from "../../../app/server/imweb-cookies";

// Imweb returns here after consent. The admin page finishes the link, because
// saving it needs the signed-in super admin's own token.
export default function handler(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  const result = readCallback(request.query, request.cookies[imwebCookies.state]);
  if (result.ok) response.setHeader("Set-Cookie", imwebCookie("code", result.code));
  return response.redirect(303, `/admin/imweb?result=${result.ok ? "ready" : result.reason}`);
}
