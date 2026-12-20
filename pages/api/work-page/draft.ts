import Anthropic from "@anthropic-ai/sdk";
import type { NextApiRequest, NextApiResponse } from "next";
import { readAdminRecord } from "../../../app/server/admin-record";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { readRecord, writeRecord } from "../../../app/server/user-firestore";
import { draftSchema, draftSystem, handleDraft, type DraftBody } from "../../../app/server/work-page-draft";
import { confirmedWork, workPhoto } from "../../../app/server/work-page-source";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: "2kb" } } };
const reviewers = new Set(["super_admin", "moderator", "support"]);

async function write(facts: string, photo: { type: string; bytes: Buffer }): Promise<unknown> {
  try {
    const message = await new Anthropic().beta.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "between_tools" },
      output_config: { effort: "low", format: { type: "json_schema", schema: draftSchema } },
      system: draftSystem,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: photo.type as "image/jpeg", data: photo.bytes.toString("base64") } }, { type: "text", text: facts }] }],
    }, { timeout: 45000, maxRetries: 0 });
    if (message.stop_reason !== "end_turn") return null;
    return JSON.parse(message.content.flatMap((block) => block.type === "text" ? [block.text] : []).join(""));
  } catch (error) {
    console.warn("Store page draft failed:", error instanceof Error ? error.name : "unknown error");
    return null;
  }
}

export default async function handler(request: NextApiRequest, response: NextApiResponse<DraftBody>) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return response.status(405).json({ error: "failed" }); }
  const authorization = request.headers.authorization;
  try {
    const result = await handleDraft(authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined, request.body, {
      ready: Boolean(process.env.ANTHROPIC_API_KEY),
      verifyToken: (token) => verifyFirebaseIdToken(token, projectId),
      isReviewer: async (token, uid) => { const admin = await readAdminRecord(token, uid); return admin?.active === true && reviewers.has(admin.role || ""); },
      readWork: (token, ownerUid, workId) => confirmedWork(token, ownerUid, workId, readRecord),
      readPage: (token, id) => readRecord(token, "work_pages", id),
      writePage: (token, id, data, expected) => writeRecord(token, "work_pages", id, data, expected),
      readPhoto: ({ work, decision }) => workPhoto(work, decision.ownerUid, 3_500_000, ["displayImageUrl", "imageUrl", "thumbnailImageUrl"]),
      write,
    });
    return response.status(result.status).json(result.body);
  } catch (error) {
    console.error("Store page draft failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ error: "failed" });
  }
}
