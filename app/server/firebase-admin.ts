import { createSign } from "node:crypto";

// Looks up another user's email with the Firebase service account, using Google's
// REST endpoints directly. The firebase-admin package is not used: its jwks-rsa
// dependency require()s the ESM-only jose package, which crashes the whole route
// on Netlify (ERR_REQUIRE_ESM). Without credentials, or on any failure, the lookup
// quietly returns null so inquiries are still saved.

const tokenUrl = "https://oauth2.googleapis.com/token";
const identityScope = "https://www.googleapis.com/auth/identitytoolkit";

const cachedTokens = new Map<string, { value: string; expiresAt: number }>();

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

function projectId() {
  return process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unframe-uau";
}

async function getAccessToken(clientEmail: string, privateKey: string, scope = identityScope) {
  const now = Math.floor(Date.now() / 1000);
  const key = clientEmail + "|" + scope;
  const cachedToken = cachedTokens.get(key);
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify({ iss: clientEmail, scope, aud: tokenUrl, iat: now, exp: now + 3600 }))}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const assertion = `${unsigned}.${base64url(signer.sign(privateKey))}`;
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Google token endpoint responded with ${response.status}.`);
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("Google token endpoint returned no access token.");
  cachedTokens.set(key, { value: body.access_token, expiresAt: Date.now() + Math.max(60, (body.expires_in || 3600) - 300) * 1000 });
  return body.access_token;
}

export async function getUserEmail(uid: string): Promise<string | null> {
  try {
    const project = projectId();
    const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    let base = "https://identitytoolkit.googleapis.com";
    let authorization: string;
    if (emulator) {
      base = `http://${emulator}/identitytoolkit.googleapis.com`;
      authorization = "Bearer owner";
    } else {
      const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
      const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
      if (!clientEmail || !privateKey) return null;
      authorization = `Bearer ${await getAccessToken(clientEmail, privateKey)}`;
    }
    const response = await fetch(`${base}/v1/projects/${encodeURIComponent(project)}/accounts:lookup`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization },
      body: JSON.stringify({ localId: [uid] }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Account lookup responded with ${response.status}.`);
    const body = await response.json() as { users?: { email?: string }[] };
    return body.users?.[0]?.email || null;
  } catch (error) {
    console.error("Artist email lookup failed:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

/** Only server credit execution uses Datastore scope; public/identity reads retain their separate path. */
export async function getFirestoreServerToken(): Promise<string> {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (process.env.FIRESTORE_EMULATOR_HOST && project?.startsWith("demo-")) return "owner";
  const email = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const key = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !key || !project || process.env.FIREBASE_ADMIN_PROJECT_ID !== project || process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("credit_execution_credentials_missing");
  }
  return getAccessToken(email, key, "https://www.googleapis.com/auth/datastore");
}
