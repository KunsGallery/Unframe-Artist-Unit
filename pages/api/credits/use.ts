import type { NextApiRequest, NextApiResponse } from "next";
import Anthropic from "@anthropic-ai/sdk";
import { verifyFirebaseIdToken } from "../../../app/server/firebase-token";
import { chargeWallet, creditLedgerId, hasCreditReceipt, lockWallet, readWallet, unlockWallet } from "../../../app/server/credit-store";
import { creditLimits, makeCreditExecutor, validCreditRequestId, type CreditOutcome } from "../../../app/server/credit-execution";
import { openCreditExecutionStore } from "../../../app/server/credit-execution-store";
import { buildPrompt, priceFor } from "../../../app/credits/credit-model";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
const holdSeconds = 90;


type Body = { text?: string; balance?: number; cost?: number; error?: string; code?: string; retry?: boolean };
type Priced = ReturnType<typeof priceFor>;
const responses = {
  balance: [402, "Not enough credits."],
  refusal: [422, "The tool couldn't write this one. No credits were used."],
  expired: [409, "The writing request expired without charging."],
  busy: [409, "Another request is still running."],
  pending: [503, "The previous request is not yet confirmed. Retry the same request to check its result."],
  request_mismatch: [409, "This request cannot be reused for different text."],
  result_expired: [409, "This request was already charged. The earlier result is unavailable. Change your text only if you want a new request."],
  account_limit: [429, "Today's writing limit has been reached."],
  global_limit: [429, "Writing tools have reached today's shared limit."],
  failed: [503, "The tool is busy. No credits were used. Please try again shortly."],
} as const;

function sendOutcome(response: NextApiResponse<Body>, outcome: CreditOutcome) {
  if (outcome.kind === "success") return response.status(200).json({ text: outcome.text, balance: outcome.balance, cost: outcome.cost });
  const [status, error] = responses[outcome.code];
  return response.status(status).json({
    code: outcome.code, error, retry: outcome.code === "pending" || outcome.code === "busy", balance: outcome.balance, cost: outcome.cost,
  });
}

async function generate(priced: Priced, timeout: number) {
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
  }, { timeout, maxRetries: 0 });
  return { text: message.stop_reason === "refusal" ? null : message.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("\n").trim() || null };
}


export const config = { maxDuration: 26 };

export default async function handler(request: NextApiRequest, response: NextApiResponse<Body>) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "This action is not available." });
  }
  response.setHeader("Cache-Control", "no-store");
  const authorization = request.headers.authorization;
  const idToken = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  if (!idToken) return response.status(401).json({ code: "signin", error: "Please sign in again." });
  if (!process.env.ANTHROPIC_API_KEY) return response.status(503).json({ code: "unavailable", error: "The writing tools are not switched on yet." });

  let uid = "";
  try { uid = (await verifyFirebaseIdToken(idToken, projectId)).uid; }
  catch { return response.status(401).json({ code: "signin", error: "Please sign in again." }); }

  if (!uid || uid.includes("/")) return response.status(401).json({ code: "signin", error: "Please sign in again." });
  const requestId = validCreditRequestId(request.body?.requestId) ? request.body.requestId : undefined;
  let priced: Priced;
  try { priced = priceFor(request.body?.tool, (request.body?.input ?? {}) as Record<string, unknown>); }
  catch (error) { return response.status(400).json({ code: error instanceof Error ? error.message : "input", error: "Please check the form." }); }


  if (process.env.CREDITS_HARDENED_EXECUTION === "1") {
    if (!requestId) return response.status(400).json({ code: "request_id", error: "Reload the page and try again." });
    const limits = creditLimits(process.env);
    try {
      if (!limits) throw new Error("invalid_limits");
      const result = await makeCreditExecutor({
        store: await openCreditExecutionStore(), limits,
        onThreshold: event => console.warn(JSON.stringify({ event: "credit_daily_attempt_threshold", ...event })),
        onFailure: stage => console.warn(JSON.stringify({ event: "credit_execution_not_confirmed", stage })),
      })({ uid, requestId, tool: priced.tool.id, values: priced.values, cost: priced.cost, reason: priced.reason }, () => generate(priced, 15000));
      return sendOutcome(response, result);
    } catch {
      console.error(JSON.stringify({ event: "credit_execution_unavailable" }));
      return response.status(503).json({ code: "unavailable", error: "Writing tools are temporarily unavailable." });
    }
  }

  let heldVersion: string | null = null;
  let stage: "preflight" | "generation" | "settlement" = "preflight";
  const operation = requestId ? creditLedgerId(uid, requestId) : undefined;
  try {
    if (operation && await hasCreditReceipt(idToken, uid, operation)) return sendOutcome(response, { kind: "error", code: "result_expired" });
    const wallet = await readWallet(idToken, uid);
    if (!wallet || wallet.balance < priced.cost) return sendOutcome(response, { kind: "error", code: "balance", balance: wallet?.balance ?? 0, cost: priced.cost });
    if (wallet.lockedAt && Date.now() - wallet.lockedAt.getTime() < holdSeconds * 1000) return sendOutcome(response, { kind: "error", code: "busy" });
    heldVersion = await lockWallet(idToken, uid, wallet);
    if (!heldVersion) return sendOutcome(response, { kind: "error", code: "busy" });

    // A matching operation may have finished while this duplicate was waiting for the wallet.
    if (operation && await hasCreditReceipt(idToken, uid, operation)) {
      await unlockWallet(idToken, uid, heldVersion);
      return sendOutcome(response, { kind: "error", code: "result_expired" });
    }
    stage = "generation";
    const { text } = await generate(priced, 22000);
    if (!text) {
      await unlockWallet(idToken, uid, heldVersion);
      return sendOutcome(response, { kind: "error", code: "refusal" });
    }
    const chars = Object.values(priced.values).reduce((sum, value) => sum + value.length, 0);
    stage = "settlement";
    try {
      const charged = await chargeWallet(idToken, uid, wallet.balance, priced.cost, priced.reason, chars, heldVersion, operation);
      return sendOutcome(response, { kind: "success", text, balance: charged.balance, cost: priced.cost });
    } catch (error) {
      if (operation && await hasCreditReceipt(idToken, uid, operation)) {
        const current = await readWallet(idToken, uid).catch(() => null);
        return sendOutcome(response, { kind: "success", text, balance: current?.balance ?? wallet.balance - priced.cost, cost: priced.cost });
      }
      throw error;
    }
  } catch {
    if (heldVersion) await unlockWallet(idToken, uid, heldVersion);
    if (stage !== "generation") return sendOutcome(response, { kind: "error", code: "pending" });
    console.warn(JSON.stringify({ event: "credit_tool_not_confirmed", stage: "legacy" }));
    return sendOutcome(response, { kind: "error", code: "failed" });
  }
}
