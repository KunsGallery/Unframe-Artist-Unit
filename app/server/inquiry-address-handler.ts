// Keeps the sealed inquiry address on the signed-in artist's public page current.
export type InquiryAddressDeps = {
  verifyToken(token: string): Promise<{ uid: string; email?: string; emailVerified?: boolean }>;
  readRecord(token: string, collection: "users" | "public_profiles", id: string): Promise<Record<string, unknown> | null>;
  writeAddress(token: string, slug: string, sealed: string): Promise<void>;
  open(sealed: unknown, uid: string): string | null;
  seal(email: string, uid: string): string;
  configured: boolean;
};
export type InquiryAddressState = "ready" | "unverified" | "unpublished" | "off";
export type InquiryAddressResult = { status: number; body: { state?: InquiryAddressState; error?: string } };

export async function handleInquiryAddress(token: string | undefined, deps: InquiryAddressDeps): Promise<InquiryAddressResult> {
  const signIn = { status: 401, body: { error: "sign_in" } };
  if (!token) return signIn;
  let account: Awaited<ReturnType<InquiryAddressDeps["verifyToken"]>>;
  try { account = await deps.verifyToken(token); } catch { return signIn; }
  const state = (value: InquiryAddressState): InquiryAddressResult => ({ status: 200, body: { state: value } });
  if (!deps.configured) return state("off");
  if (!account.email || account.emailVerified !== true) return state("unverified");
  const slug = (await deps.readRecord(token, "users", account.uid))?.publicSlug;
  const page = typeof slug === "string" && slug ? await deps.readRecord(token, "public_profiles", slug) : null;
  if (typeof slug !== "string" || !page || page.ownerUid !== account.uid) return state("unpublished");
  if (deps.open(page.inquiryMail, account.uid) !== account.email) await deps.writeAddress(token, slug, deps.seal(account.email, account.uid));
  return state("ready");
}
