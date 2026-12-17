import type { NextApiRequest, NextApiResponse } from "next";
import Anthropic from "@anthropic-ai/sdk";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { chargeWallet, lockWallet, readWallet, unlockWallet } from "../../../app/server/credit-store";
import { buildPrompt, priceFor } from "../../../app/credits/credit-model";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
const holdSeconds = 90;

type Body = { text?: string; balance?: number; cost?: number; error?: string; code?: string };

export const config = { maxDuration: 26 };

export default async function handler(request: NextApiRequest, response: NextApiResponse<Body>) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "This action is not available." });
  }
  const authorization = request.headers.authorization;
  const idToken = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  if (!idToken) return response.status(401).json({ code: "signin", error: "Please sign in again." });
  if (!process.env.ANTHROPIC_API_KEY) return response.status(503).json({ code: "unavailable", error: "The writing tools are not switched on yet." });

  let uid = "";
  try { uid = (await verifyFirebaseIdToken(idToken, projectId)).uid; }
  catch { return response.status(401).json({ code: "signin", error: "Please sign in again." }); }

  let priced: ReturnType<typeof priceFor>;
  try { priced = priceFor(request.body?.tool, (request.body?.input ?? {}) as Record<string, unknown>); }
  catch (error) { return response.status(400).json({ code: error instanceof Error ? error.message : "input", error: "Please check the form." }); }

  let locked = false;
  try {
    const wallet = await readWallet(idToken, uid);
    if (!wallet || wallet.balance < priced.cost) return response.status(402).json({ code: "balance", balance: wallet?.balance ?? 0, cost: priced.cost, error: "Not enough credits." });
    if (wallet.lockedAt && Date.now() - wallet.lockedAt.getTime() < holdSeconds * 1000) return response.status(409).json({ code: "busy", error: "Another request is still running." });
    locked = await lockWallet(idToken, uid, wallet);
    if (!locked) return response.status(409).json({ code: "busy", error: "Another request is still running." });

    const prompt = buildPrompt(priced.tool.id, priced.values);
    const client = new Anthropic();
    const message = await client.beta.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 1600,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "between_tools" },
      output_config: { effort: "low" },
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
    }, { timeout: 22000, maxRetries: 0 });
    const text = message.stop_reason === "refusal" ? "" : message.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("\n").trim();
    if (!text) {
      await unlockWallet(idToken, uid);
      return response.status(422).json({ code: "refusal", error: "The tool couldn't write this one. No credits were used." });
    }
    const chars = Object.values(priced.values).reduce((sum, value) => sum + value.length, 0);
    const charged = await chargeWallet(idToken, uid, wallet.balance, priced.cost, priced.reason, chars);
    return response.status(200).json({ text, balance: charged.balance, cost: priced.cost });
  } catch (error) {
    if (locked) await unlockWallet(idToken, uid);
    console.error("Credit tool failed:", error instanceof Error ? error.message : "unknown error");
    return response.status(503).json({ code: "failed", error: "The tool is busy. No credits were used. Please try again shortly." });
  }
}
