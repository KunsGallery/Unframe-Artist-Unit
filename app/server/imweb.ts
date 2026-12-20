// Imweb Open API calls and the encrypted store connection record.
// Spec: https://developers-docs.imweb.me/reference/openapi.json
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { documentsUrl } from "./public-firestore";

const origin = "https://openapi.imweb.me";
export const imwebScope = "site-info:write product:write";

export type ImwebConfig = { clientId: string; clientSecret: string; redirectUri: string };
export type ImwebTokens = { accessToken: string; refreshToken: string };
export type ImwebConnection = { siteCode: string; status: "linking" | "linked"; siteName: string; sealed: string; tokenAt: number; linkedBy: string };

export class ImwebError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export function authorizeUrl(config: ImwebConfig, siteCode: string, state: string) {
  return `${origin}/oauth2/authorize?${new URLSearchParams({ responseType: "code", clientId: config.clientId, redirectUri: config.redirectUri, scope: imwebScope, state, siteCode })}`;
}

async function read(response: Response) {
  const body = await response.json().catch(() => ({})) as { data?: unknown; errorCode?: unknown; message?: unknown; error?: { errorCode?: unknown; message?: unknown } };
  if (!response.ok) throw new ImwebError(response.status, String(body.errorCode ?? body.error?.errorCode ?? ""), String(body.message ?? body.error?.message ?? "Imweb request failed."));
  return body.data;
}

async function requestTokens(fields: Record<string, string>): Promise<ImwebTokens> {
  const data = await read(await fetch(`${origin}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  })) as Partial<ImwebTokens> | undefined;
  if (!data?.accessToken || !data.refreshToken) throw new ImwebError(502, "", "Imweb returned no tokens.");
  return { accessToken: data.accessToken, refreshToken: data.refreshToken };
}

export const exchangeCode = ({ clientId, clientSecret, redirectUri }: ImwebConfig, code: string) =>
  requestTokens({ grantType: "authorization_code", clientId, clientSecret, redirectUri, code });

export const refreshTokens = ({ clientId, clientSecret }: ImwebConfig, refreshToken: string) =>
  requestTokens({ grantType: "refresh_token", clientId, clientSecret, refreshToken });

async function call(method: "GET" | "PATCH", path: string, accessToken: string) {
  return read(await fetch(`${origin}${path}`, { method, headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(8000) }));
}

export const completeIntegration = async (accessToken: string) => { await call("PATCH", "/site-info/integration-complete", accessToken); };
export const cancelIntegration = async (accessToken: string) => { await call("PATCH", "/site-info/integration-cancellation", accessToken); };

export async function readSite(accessToken: string): Promise<{ siteCode: string; name: string }> {
  const data = await call("GET", "/site-info", accessToken) as { siteCode?: string; unitList?: { name?: string }[] } | undefined;
  return { siteCode: String(data?.siteCode ?? ""), name: (data?.unitList ?? []).map((unit) => unit.name).filter(Boolean).join(", ") };
}

export type ImwebCategory = { code: string; name: string };
export async function readUnits(accessToken: string): Promise<{ unitCode: string; currency: string }[]> {
  const data = await call("GET", "/site-info", accessToken) as { unitList?: { unitCode?: string; currency?: string }[] } | undefined;
  return (data?.unitList ?? []).flatMap((unit) => unit.unitCode ? [{ unitCode: unit.unitCode, currency: unit.currency ?? "" }] : []);
}

type CategoryNode = { categoryCode?: string; name?: string; children?: CategoryNode[] };
export async function readCategories(accessToken: string, unitCode: string): Promise<ImwebCategory[]> {
  const flatten = (nodes: CategoryNode[], parent: string): ImwebCategory[] => nodes.flatMap((node) => {
    const name = [parent, node.name].filter(Boolean).join(" › ");
    return [...(node.categoryCode ? [{ code: node.categoryCode, name }] : []), ...flatten(node.children ?? [], name)];
  });
  return flatten((await call("GET", `/products/shop-categories?${new URLSearchParams({ unitCode })}`, accessToken) as CategoryNode[] | undefined) ?? [], "");
}

async function upload(path: string, accessToken: string, form: FormData, timeout: number) {
  return read(await fetch(`${origin}${path}`, { method: "POST", headers: { authorization: `Bearer ${accessToken}` }, body: form, cache: "no-store", signal: AbortSignal.timeout(timeout) }));
}
const jpeg = (bytes: Buffer) => new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });

/** Stores one picture for use inside a description and returns its public address. */
export async function uploadImage(accessToken: string, bytes: Buffer, name: string): Promise<string> {
  const form = new FormData();
  form.append("images", jpeg(bytes), name);
  const data = await upload("/products/images", accessToken, form, 20000) as { images?: { url?: string }[] } | undefined;
  const url = data?.images?.[0]?.url;
  if (!url) throw new ImwebError(502, "", "Imweb returned no image address.");
  return url;
}

/** Nested values become bracket names ("a[b][0]"), which is how Imweb reads a form. */
export function bracketFields(value: unknown, name = ""): [string, string][] {
  if (value === undefined || value === null) return [];
  if (typeof value !== "object") return [[name, String(value)]];
  return Object.entries(value).flatMap(([key, item]) => bracketFields(item, name ? `${name}[${key}]` : key));
}

export async function createProduct(accessToken: string, product: Record<string, unknown>, images: Buffer[]): Promise<{ productNo: number; productCode: string }> {
  const form = new FormData();
  for (const [name, value] of bracketFields(product)) form.append(name, value);
  images.forEach((bytes, index) => form.append("productImages", jpeg(bytes), `work-${index + 1}.jpg`));
  const data = await upload("/products", accessToken, form, 20000) as { prodNo?: number; prodCode?: string } | undefined;
  if (!data?.prodNo) throw new ImwebError(502, "", "Imweb returned no product number.");
  return { productNo: data.prodNo, productCode: data.prodCode ?? "" };
}

const tokenKey = (clientSecret: string) => createHash("sha256").update(`uau-imweb-tokens:${clientSecret}`).digest();

/** Tokens are unreadable in the database without the Netlify client secret. */
export function sealTokens(tokens: ImwebTokens, clientSecret: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(clientSecret), nonce);
  const body = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString("base64url");
}

export function openTokens(sealed: string, clientSecret: string): ImwebTokens | null {
  try {
    const bytes = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", tokenKey(clientSecret), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as ImwebTokens;
  } catch { return null; }
}

// private_integrations/imweb, read and written with the super admin's own ID token.
async function record(idToken: string, method: "GET" | "PATCH" | "DELETE", fields?: Record<string, unknown>) {
  const base = documentsUrl();
  if (!base) throw new Error("Firestore is not configured.");
  const response = await fetch(`${base}/private_integrations/imweb`, {
    method,
    headers: { authorization: `Bearer ${idToken}`, ...(fields && { "content-type": "application/json" }) },
    body: fields && JSON.stringify({ fields }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (method === "GET" && response.status === 404) return null;
  if (!response.ok) throw new Error(`Imweb connection ${method} failed with ${response.status}.`);
  return (await response.json() as { fields?: Record<string, { stringValue?: string; integerValue?: string }> }).fields ?? {};
}

export async function readConnection(idToken: string): Promise<ImwebConnection | null> {
  const fields = await record(idToken, "GET");
  if (!fields) return null;
  const text = (key: string) => fields[key]?.stringValue ?? "";
  return { siteCode: text("siteCode"), status: text("status") === "linked" ? "linked" : "linking", siteName: text("siteName"), sealed: text("sealed"), tokenAt: Number(fields.tokenAt?.integerValue ?? 0), linkedBy: text("linkedBy") };
}

export async function saveConnection(idToken: string, value: ImwebConnection) {
  await record(idToken, "PATCH", Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeof item === "number" ? { integerValue: String(item) } : { stringValue: item }])));
}

export async function deleteConnection(idToken: string) { await record(idToken, "DELETE"); }
