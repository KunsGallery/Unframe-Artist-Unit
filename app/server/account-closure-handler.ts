// Tells the team that an account is closing, before anything is removed. The
// person's browser then deletes what firestore.rules let them delete; the team
// clears the rest (inquiries, approval record, files).
import type { AccountClosureMailInput, MailMessage } from "./inquiry-email";

export type AccountClosureDeps = {
  verifyToken(token: string): Promise<{ uid: string; email?: string; authTime?: number }>;
  readUser(token: string, uid: string): Promise<Record<string, unknown> | null>;
  send(message: MailMessage): Promise<boolean>;
  buildMail(input: AccountClosureMailInput, opts: { from: string; to: string }): MailMessage;
  now(): number;
  config: { from?: string; to?: string; hasApiKey: boolean };
};
export type AccountClosureResult = { status: number; body: { ok?: true; error?: "sign_in" | "recent_login" | "unavailable" } };

const recent = 10 * 60;

export async function handleAccountClosure(token: string | undefined, deps: AccountClosureDeps): Promise<AccountClosureResult> {
  const fail = (status: number, error: NonNullable<AccountClosureResult["body"]["error"]>): AccountClosureResult => ({ status, body: { error } });
  if (!token) return fail(401, "sign_in");
  let account: Awaited<ReturnType<AccountClosureDeps["verifyToken"]>>;
  try { account = await deps.verifyToken(token); } catch { return fail(401, "sign_in"); }
  if (!account.authTime || deps.now() / 1000 - account.authTime > recent) return fail(403, "recent_login");
  const { from, to, hasApiKey } = deps.config;
  if (!from || !to || !hasApiKey) return fail(503, "unavailable");
  const user = await deps.readUser(token, account.uid);
  const mail = deps.buildMail({ uid: account.uid, email: account.email || "", name: String(user?.artistName || user?.displayName || ""), slug: typeof user?.publicSlug === "string" ? user.publicSlug : "" }, { from, to });
  try { if (await deps.send(mail)) return { status: 200, body: { ok: true } }; } catch { /* reported below */ }
  return fail(503, "unavailable");
}
