// Mails the team when someone asks to change the role they chose at sign-up.
// The request itself is written by the person's own browser (firestore.rules
// check it); this only reads it back with their token and sends one notice.
import type { MailMessage, RoleRequestMailInput } from "./inquiry-email";

export type RoleRequestDeps = {
  verifyToken(token: string): Promise<{ uid: string }>;
  readUser(token: string, uid: string): Promise<Record<string, unknown> | null>;
  send(message: MailMessage): Promise<boolean>;
  buildMail(input: RoleRequestMailInput, opts: { from: string; to: string; siteUrl: string }): MailMessage;
  roleName(value: unknown): string;
  now(): number;
  config: { from?: string; to?: string; siteUrl: string; hasApiKey: boolean };
};
export type RoleRequestResult = { status: number; body: { ok?: true; mailed?: boolean; error?: string } };

const fresh = 10 * 60 * 1000;
const fail = (status: number, error: string): RoleRequestResult => ({ status, body: { error } });
const time = (value: unknown) => value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;

export async function handleRoleRequest(token: string | undefined, deps: RoleRequestDeps): Promise<RoleRequestResult> {
  if (!token) return fail(401, "sign_in");
  let uid: string;
  try { uid = (await deps.verifyToken(token)).uid; } catch { return fail(401, "sign_in"); }
  const user = await deps.readUser(token, uid);
  const requested = user?.requestedAccountType, note = typeof user?.roleRequestNote === "string" ? user.roleRequestNote.trim() : "";
  if (!user || !requested || !note) return fail(400, "no_request");
  // Only a request written moments ago is mailed, so calling this again does not resend old ones.
  const at = time(user.roleRequestedAt);
  if (!Number.isFinite(at) || deps.now() - at > fresh) return fail(409, "stale");
  const { from, to, siteUrl, hasApiKey } = deps.config;
  if (!from || !to || !hasApiKey) return { status: 200, body: { ok: true, mailed: false } };
  const name = String(user.displayName || user.artistName || user.email || uid);
  const mail = deps.buildMail({ name, email: typeof user.email === "string" ? user.email : "", current: deps.roleName(user.accountType), requested: deps.roleName(requested), note }, { from, to, siteUrl });
  try { return { status: 200, body: { ok: true, mailed: await deps.send(mail) } }; }
  catch { return { status: 200, body: { ok: true, mailed: false } }; }
}
