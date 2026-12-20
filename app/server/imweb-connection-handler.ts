// Links, checks and unlinks the Imweb store. Super admins only.
import type { ImwebConfig, ImwebConnection, ImwebTokens } from "./imweb";

export type ImwebDeps = {
  verifyToken(token: string): Promise<{ uid: string }>;
  readAdmin(token: string, uid: string): Promise<{ active?: unknown; role?: unknown } | null>;
  config: Partial<ImwebConfig>;
  now(): number;
  newState(): string;
  authorizeUrl(config: ImwebConfig, siteCode: string, state: string): string;
  exchangeCode(config: ImwebConfig, code: string): Promise<ImwebTokens>;
  refreshTokens(config: ImwebConfig, refreshToken: string): Promise<ImwebTokens>;
  completeIntegration(accessToken: string): Promise<void>;
  cancelIntegration(accessToken: string): Promise<void>;
  readSite(accessToken: string): Promise<{ siteCode: string; name: string }>;
  sealTokens(tokens: ImwebTokens, clientSecret: string): string;
  openTokens(sealed: string, clientSecret: string): ImwebTokens | null;
  readConnection(idToken: string): Promise<ImwebConnection | null>;
  saveConnection(idToken: string, value: ImwebConnection): Promise<void>;
  deleteConnection(idToken: string): Promise<void>;
};

export type ImwebErrorCode = "sign_in" | "forbidden" | "bad_request" | "not_configured" | "expired" | "not_linked" | "relink" | "imweb";
export type ImwebBody = { connection?: { siteCode: string; siteName: string; status: "linking" | "linked" } | null; url?: string; error?: ImwebErrorCode; detail?: string; missing?: string[] };
/** `state` and `clear` tell the route what to do with its short-lived cookies. */
export type ImwebResult = { status: number; body: ImwebBody; state?: string; clear?: true };

// Access tokens last two hours; renew a little early.
const tokenLife = 110 * 60 * 1000;
const fail = (status: number, error: ImwebErrorCode, extra: Partial<ImwebBody> = {}): ImwebResult => ({ status, body: { error, ...extra } });
const view = (item: ImwebConnection | null): ImwebBody => ({ connection: item && { siteCode: item.siteCode, siteName: item.siteName, status: item.status } });
const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;
export const isImweb = (error: unknown): error is Error & { status: number; code: string } => error instanceof Error && typeof codeOf(error) === "string" && typeof (error as { status?: unknown }).status === "number";

type TokenDeps = Pick<ImwebDeps, "now" | "refreshTokens" | "sealTokens" | "openTokens" | "saveConnection">;
/** Tokens ready to use, renewed and saved again when they are old. `relink` means the saved link is dead. */
export async function freshTokens(idToken: string, connection: ImwebConnection, config: ImwebConfig, deps: TokenDeps): Promise<{ connection: ImwebConnection; tokens: ImwebTokens } | { relink: string }> {
  const saved = deps.openTokens(connection.sealed, config.clientSecret);
  if (!saved) return { relink: "" };
  if (deps.now() - connection.tokenAt <= tokenLife) return { connection, tokens: saved };
  let tokens: ImwebTokens;
  try { tokens = await deps.refreshTokens(config, saved.refreshToken); } catch (error) {
    if (isImweb(error) && error.status < 500 && error.status !== 429) return { relink: error.message };
    throw error;
  }
  const renewed = { ...connection, sealed: deps.sealTokens(tokens, config.clientSecret), tokenAt: deps.now() };
  await deps.saveConnection(idToken, renewed);
  return { connection: renewed, tokens };
}

export async function handleImweb(token: string | undefined, body: unknown, pending: { state?: string; code?: string }, deps: ImwebDeps): Promise<ImwebResult> {
  if (!token) return fail(401, "sign_in");
  let uid: string;
  try { uid = (await deps.verifyToken(token)).uid; } catch { return fail(401, "sign_in"); }
  const admin = await deps.readAdmin(token, uid);
  if (admin?.active !== true || admin.role !== "super_admin") return fail(403, "forbidden");

  const { clientId, clientSecret, redirectUri } = deps.config;
  const missing = [!clientId && "IMWEB_CLIENT_ID", !clientSecret && "IMWEB_CLIENT_SECRET"].filter((name): name is string => Boolean(name));
  if (!clientId || !clientSecret || !redirectUri) return fail(503, "not_configured", { missing });
  const config: ImwebConfig = { clientId, clientSecret, redirectUri };
  const input = (body ?? {}) as { action?: unknown; siteCode?: unknown };

  if (input.action === "start") {
    const siteCode = typeof input.siteCode === "string" ? input.siteCode : "";
    if (!/^S[A-Za-z0-9]{8,40}$/.test(siteCode)) return fail(400, "bad_request");
    const state = `${siteCode}.${deps.newState()}`;
    return { status: 200, body: { url: deps.authorizeUrl(config, siteCode, state) }, state };
  }

  async function confirm(connection: ImwebConnection, accessToken: string) {
    if (connection.status === "linking") {
      // 30128: Imweb already counts this site as linked. The read below proves it.
      try { await deps.completeIntegration(accessToken); } catch (error) { if (codeOf(error) !== "30128") throw error; }
    }
    const site = await deps.readSite(accessToken);
    const linked: ImwebConnection = { ...connection, status: "linked", siteName: site.name };
    await deps.saveConnection(token!, linked);
    return linked;
  }

  try {
    if (input.action === "finish") {
      if (!pending.state || !pending.code) return { ...fail(400, "expired"), clear: true };
      const siteCode = pending.state.split(".")[0];
      const tokens = await deps.exchangeCode(config, pending.code);
      // Saved before completing, so a failed step can be retried with "check".
      const connection: ImwebConnection = { siteCode, status: "linking", siteName: "", sealed: deps.sealTokens(tokens, clientSecret), tokenAt: deps.now(), linkedBy: uid };
      await deps.saveConnection(token, connection);
      return { status: 200, body: view(await confirm(connection, tokens.accessToken)), clear: true };
    }

    const saved = await deps.readConnection(token);
    if (input.action === "status") return { status: 200, body: view(saved) };
    if (input.action !== "check" && input.action !== "unlink") return fail(400, "bad_request");
    if (!saved) return fail(404, "not_linked");

    const fresh = await freshTokens(token, saved, config, deps);
    if ("relink" in fresh) return fail(409, "relink", fresh.relink ? { detail: fresh.relink } : {});
    const { connection, tokens } = fresh;
    if (input.action === "check") return { status: 200, body: view(await confirm(connection, tokens.accessToken)) };

    // 30130: Imweb has no completed link left, so only our record remains.
    try { await deps.cancelIntegration(tokens.accessToken); } catch (error) { if (codeOf(error) !== "30130") throw error; }
    await deps.deleteConnection(token);
    return { status: 200, body: { connection: null } };
  } catch (error) {
    if (!isImweb(error)) throw error;
    return { ...fail(502, "imweb", { detail: [error.code, error.message].filter(Boolean).join(" · ") }), ...(input.action === "finish" && { clear: true as const }) };
  }
}
