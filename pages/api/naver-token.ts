import type { NextApiRequest, NextApiResponse } from "next";
import { naverClientId } from "../../app/login/naver-client-id";
import { exchangeNaverCode } from "../../app/server/naver-token";

export default async function handler(request: NextApiRequest, response: NextApiResponse<{ idToken?: string; error?: string }>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).json({ error: "failed" }); }
  try {
    const result = await exchangeNaverCode(request.body, request.headers.origin || "", naverClientId);
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Naver did not answer:", error instanceof Error ? error.message : "unknown error");
    return response.status(502).json({ error: "unreachable" });
  }
}
