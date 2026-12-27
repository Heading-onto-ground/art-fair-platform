/**
 * Instagram integration env (V6.3). Never log secret values.
 */
export type InstagramRuntimeConfig = {
  appId: string;
  appSecret: string;
  configId: string | null;
  tokenEncKey: string;
  redirectUri: string;
  mockOAuth: boolean;
  store: "memory" | "sql";
  deauthorizeUrl: string;
  dataDeletionUrl: string;
  privacyPolicyUrl: string;
};

export function publicBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = String(env.INSTAGRAM_PUBLIC_BASE_URL || env.NEXT_PUBLIC_APP_URL || "").trim();
  if (explicit) return explicit.replace(/\/$/, "");
  if (env.VERCEL_URL) return `https://${String(env.VERCEL_URL).replace(/\/$/, "")}`;
  return "http://localhost:3000";
}

function baseUrl(): string {
  return publicBaseUrl();
}

export function defaultRedirectUri(): string {
  return `${baseUrl()}/api/instagram/callback`;
}

export function defaultDeauthorizeUrl(): string {
  return `${baseUrl()}/api/instagram/deauthorize`;
}

export function defaultDataDeletionUrl(): string {
  return `${baseUrl()}/api/instagram/data-deletion`;
}

export function instagramMockOAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.INSTAGRAM_TEST_HOST === "1") return false;
  if (env.INSTAGRAM_MOCK_OAUTH === "0") return false;
  // Production never enables implicit or explicit mock OAuth (real Meta credentials required).
  if (env.NODE_ENV === "production") return false;
  if (env.INSTAGRAM_MOCK_OAUTH === "1") return true;
  // Local dev: default to mock until real App ID + secret are configured.
  const id = String(env.INSTAGRAM_APP_ID || "").trim();
  const secret = String(env.INSTAGRAM_APP_SECRET || "").trim();
  return !(id && secret);
}

export function loadInstagramConfig(env: NodeJS.ProcessEnv = process.env): InstagramRuntimeConfig | null {
  const mockOAuth = instagramMockOAuthEnabled(env);
  const appId = String(env.INSTAGRAM_APP_ID || (mockOAuth ? "mock_app_id" : "")).trim();
  const appSecret = String(env.INSTAGRAM_APP_SECRET || (mockOAuth ? "mock_app_secret_dev_only" : "")).trim();
  const tokenEncKey =
    String(env.INSTAGRAM_TOKEN_ENC_KEY || "").trim() ||
    (mockOAuth ? Buffer.alloc(32, 7).toString("base64") : "");
  if (!mockOAuth && (!appId || !appSecret || !tokenEncKey)) return null;

  const store = env.INSTAGRAM_STORE === "sql" ? "sql" : "memory";
  const redirectUri = String(env.INSTAGRAM_REDIRECT_URI || defaultRedirectUri()).trim();
  return {
    appId,
    appSecret,
    configId: String(env.INSTAGRAM_CONFIG_ID || env.META_CONFIG_ID || "").trim() || null,
    tokenEncKey,
    redirectUri,
    mockOAuth,
    store,
    deauthorizeUrl: String(env.INSTAGRAM_DEAUTHORIZE_URL || defaultDeauthorizeUrl()).trim(),
    dataDeletionUrl: String(env.INSTAGRAM_DATA_DELETION_URL || defaultDataDeletionUrl()).trim(),
    privacyPolicyUrl: String(env.INSTAGRAM_PRIVACY_POLICY_URL || `${baseUrl()}/privacy`).trim(),
  };
}

export function oauthStateSecret(env: NodeJS.ProcessEnv = process.env): string {
  const fromIg = String(env.INSTAGRAM_APP_SECRET || "").trim();
  if (fromIg) return fromIg;
  const session = String(env.SESSION_SECRET || "").trim();
  if (session) return session;
  return "dev-insecure-oauth-state-secret";
}