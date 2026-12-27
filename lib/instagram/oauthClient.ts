import type { InstagramRuntimeConfig } from "./config";

export type ShortLivedTokenResponse = {
  access_token: string;
  user_id: string;
};

export type LongLivedTokenResponse = {
  access_token: string;
  token_type?: string;
  expires_in: number;
};

export type IgProfileResponse = {
  user_id: string;
  username: string;
  account_type?: string;
};

export type TokenBundle = {
  shortLived: ShortLivedTokenResponse;
  longLived: LongLivedTokenResponse;
  profile: IgProfileResponse;
};

export type OAuthHttp = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

const defaultHttp: OAuthHttp = { fetch: (input, init) => fetch(input, init) };

export async function exchangeCodeForTokens(
  config: InstagramRuntimeConfig,
  code: string,
  http: OAuthHttp = defaultHttp,
): Promise<TokenBundle> {
  if (config.mockOAuth) {
    if (code !== "mock_oauth_success" && !code.startsWith("mock_")) {
      throw new Error("invalid_mock_code");
    }
    const userSuffix = code === "mock_oauth_success" ? "1wh13" : code.replace(/^mock_/, "");
    const short: ShortLivedTokenResponse = { access_token: `mock_short_${userSuffix}`, user_id: `mock_ig_${userSuffix}` };
    const long: LongLivedTokenResponse = { access_token: `mock_long_${userSuffix}`, expires_in: 60 * 24 * 60 * 60 };
    const profile: IgProfileResponse = {
      user_id: short.user_id,
      username: userSuffix,
      account_type: "Media_Creator",
    };
    return { shortLived: short, longLived: long, profile };
  }

  const body = new URLSearchParams({
    client_id: config.appId,
    client_secret: config.appSecret,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
    code,
  });
  const shortRes = await http.fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!shortRes.ok) throw new Error("token_exchange_failed");
  const shortLived = (await shortRes.json()) as ShortLivedTokenResponse;
  if (!shortLived?.access_token || !shortLived?.user_id) throw new Error("token_exchange_invalid");

  const longUrl = new URL("https://graph.instagram.com/access_token");
  longUrl.searchParams.set("grant_type", "ig_exchange_token");
  longUrl.searchParams.set("client_secret", config.appSecret);
  longUrl.searchParams.set("access_token", shortLived.access_token);
  const longRes = await http.fetch(longUrl.toString(), { method: "GET" });
  if (!longRes.ok) throw new Error("long_lived_exchange_failed");
  const longLived = (await longRes.json()) as LongLivedTokenResponse;
  if (!longLived?.access_token || !longLived?.expires_in) throw new Error("long_lived_invalid");

  const meUrl = new URL("https://graph.instagram.com/v21.0/me");
  meUrl.searchParams.set(
    "fields",
    "user_id,username,account_type",
  );
  meUrl.searchParams.set("access_token", longLived.access_token);
  const meRes = await http.fetch(meUrl.toString(), { method: "GET" });
  if (!meRes.ok) throw new Error("profile_fetch_failed");
  const profile = (await meRes.json()) as IgProfileResponse;
  if (!profile?.user_id || !profile?.username) throw new Error("profile_invalid");

  return { shortLived, longLived, profile };
}

export async function refreshLongLivedToken(
  accessToken: string,
  config: InstagramRuntimeConfig,
  http: OAuthHttp = defaultHttp,
): Promise<LongLivedTokenResponse> {
  if (config.mockOAuth) {
    return { access_token: accessToken.replace("short", "long_refreshed"), expires_in: 60 * 24 * 60 * 60 };
  }
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", accessToken);
  const res = await http.fetch(url.toString(), { method: "GET" });
  if (!res.ok) throw new Error("refresh_failed");
  const data = (await res.json()) as LongLivedTokenResponse;
  if (!data?.access_token) throw new Error("refresh_invalid");
  return data;
}