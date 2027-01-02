import crypto from "crypto";

/* ---------- token vault (server only) ---------- */

const ALGO = "aes-256-gcm";

function keyFromEnv(raw: string | undefined): Buffer {
  if (!raw) throw new Error("INSTAGRAM_TOKEN_ENC_KEY is not set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("INSTAGRAM_TOKEN_ENC_KEY must be 32 bytes, base64 encoded");
  return key;
}

/** Output: v1.<iv>.<tag>.<ciphertext>, each base64url. Never log or return this to a client. */
export function encryptToken(plain: string, rawKey = process.env.INSTAGRAM_TOKEN_ENC_KEY): string {
  const key = keyFromEnv(rawKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv, tag, ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptToken(blob: string, rawKey = process.env.INSTAGRAM_TOKEN_ENC_KEY): string {
  const key = keyFromEnv(rawKey);
  const [v, iv, tag, ct] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("unsupported token blob");
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

/** Long-lived tokens last 60 days and can be refreshed once they are at least 24h old. */
export const TOKEN_REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const TOKEN_MIN_AGE_FOR_REFRESH_MS = 24 * 60 * 60 * 1000;

export function shouldRefreshToken(issuedAt: Date, expiresAt: Date, now: Date): boolean {
  if (expiresAt.getTime() <= now.getTime()) return false; // already expired: needs reconnect, not refresh
  const age = now.getTime() - issuedAt.getTime();
  const left = expiresAt.getTime() - now.getTime();
  return age >= TOKEN_MIN_AGE_FOR_REFRESH_MS && left <= TOKEN_REFRESH_WINDOW_MS;
}

/* ---------- OAuth state (CSRF) ---------- */

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

/** Locales allowed inside signed OAuth state (no open redirects). */
export const OAUTH_STATE_LOCALES = ["en", "ko", "ja", "zh-Hans", "zh-Hant"] as const;
export type OAuthStateLocale = (typeof OAUTH_STATE_LOCALES)[number];

export function normalizeOAuthLocale(raw: unknown): OAuthStateLocale | null {
  if (typeof raw !== "string") return null;
  return (OAUTH_STATE_LOCALES as readonly string[]).includes(raw) ? (raw as OAuthStateLocale) : null;
}

function hmac(secret: string, data: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export type SignedOAuthState = {
  userId: string;
  locale: OAuthStateLocale | null;
};

/** The state binds the OAuth round trip to the logged-in ROB user (and optional UI locale). */
export function signOAuthState(
  userId: string,
  secret: string,
  now = new Date(),
  locale: OAuthStateLocale | null = null,
): string {
  const body: { u: string; t: number; n: string; l?: OAuthStateLocale } = {
    u: userId,
    t: now.getTime(),
    n: crypto.randomBytes(8).toString("hex"),
  };
  const normalized = normalizeOAuthLocale(locale);
  if (normalized) body.l = normalized;
  const payload = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${payload}.${hmac(secret, payload)}`;
}

/** HMAC + TTL parse. Locale is only returned when it is in the allowlist. */
export function readSignedOAuthState(
  state: string,
  secret: string,
  now = new Date(),
): SignedOAuthState | null {
  const [payload, sig] = state.split(".");
  if (!payload || !sig || !safeEqual(sig, hmac(secret, payload))) return null;
  try {
    const { u, t, l } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: unknown;
      t?: unknown;
      l?: unknown;
    };
    if (typeof u !== "string" || typeof t !== "number") return null;
    if (now.getTime() - t < 0 || now.getTime() - t > OAUTH_STATE_TTL_MS) return null;
    return { userId: u, locale: normalizeOAuthLocale(l) };
  } catch {
    return null;
  }
}

export function verifyOAuthState(
  state: string,
  expectedUserId: string,
  secret: string,
  now = new Date(),
): boolean {
  const parsed = readSignedOAuthState(state, secret, now);
  return parsed !== null && parsed.userId === expectedUserId;
}

export function buildAuthorizeUrl(params: { clientId: string; redirectUri: string; state: string }): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", params.clientId);
  u.searchParams.set("redirect_uri", params.redirectUri);
  u.searchParams.set("response_type", "code");
  // Minimum scope: read profile and media. No publish, comments or messages.
  u.searchParams.set("scope", "instagram_business_basic");
  u.searchParams.set("state", params.state);
  return u.toString();
}

/* ---------- Meta deauthorize / data deletion signed_request ---------- */

/** Returns the Meta user id only when the signature matches the app secret. */
export function parseSignedRequest(signedRequest: string, appSecret: string): { userId: string } | null {
  const [sig, payload] = signedRequest.split(".");
  if (!sig || !payload) return null;
  if (!safeEqual(sig, hmac(appSecret, payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (data?.algorithm && String(data.algorithm).toUpperCase() !== "HMAC-SHA256") return null;
    return data?.user_id ? { userId: String(data.user_id) } : null;
  } catch {
    return null;
  }
}
