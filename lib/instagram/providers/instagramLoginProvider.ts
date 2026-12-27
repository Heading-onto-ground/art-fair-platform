import { buildAuthorizeUrl, shouldRefreshToken as shouldRefreshTokenLib } from "../security";
import { exchangeCodeForTokens, type OAuthHttp } from "../oauthClient";
import type { InstagramRuntimeConfig } from "../config";
import type { InstagramAuthProvider, OAuthAuthorizeParams, OAuthTokenResult } from "./types";
import { fetchRealInstagramLoginMediaPage } from "./graphClients";
import { META_GRAPH_API_VERSION } from "../unified/constants";

export function createInstagramLoginProvider(
  config: InstagramRuntimeConfig,
  http?: OAuthHttp,
): InstagramAuthProvider {
  const fetcher = http ?? { fetch: (input, init) => fetch(input, init) };
  return {
    kind: "instagram_login",
    buildAuthorizeUrl(params: OAuthAuthorizeParams) {
      return buildAuthorizeUrl({
        clientId: params.clientId,
        redirectUri: params.redirectUri,
        state: params.state,
      });
    },
    async exchangeAuthorizationCode(code: string, redirectUri: string): Promise<OAuthTokenResult> {
      const bundle = await exchangeCodeForTokens({ ...config, redirectUri }, code, fetcher);
      const now = new Date();
      return {
        accessToken: bundle.longLived.access_token,
        expiresAt: new Date(now.getTime() + bundle.longLived.expires_in * 1000),
        tokenIssuedAt: now,
        igUserId: bundle.profile.user_id,
        igUsername: bundle.profile.username,
        accountType: bundle.profile.account_type === "BUSINESS" ? "Business" : "Media_Creator",
        metaUserId: bundle.shortLived.user_id ? String(bundle.shortLived.user_id) : null,
      };
    },
    shouldRefreshToken(connection, now) {
      if (!connection.tokenExpiresAt || !connection.tokenIssuedAt) return false;
      return shouldRefreshTokenLib(connection.tokenIssuedAt, connection.tokenExpiresAt, now);
    },
    async discoverAuthorizedInstagramAccounts(accessToken: string) {
      const url = new URL(`https://graph.instagram.com/${META_GRAPH_API_VERSION}/me`);
      url.searchParams.set("fields", "user_id,username,account_type");
      url.searchParams.set("access_token", accessToken);
      const res = await fetcher.fetch(url.toString());
      if (!res.ok) throw new Error("profile_fetch_failed");
      const profile = (await res.json()) as { user_id?: string; username?: string; account_type?: string };
      if (!profile.user_id || !profile.username) throw new Error("profile_invalid");
      return [
        {
          igUserId: profile.user_id,
          igUsername: profile.username,
          accountType: profile.account_type,
        },
      ];
    },
    async fetchMediaPage(accessToken, igUserId, after) {
      return fetchRealInstagramLoginMediaPage(accessToken, igUserId, after, fetcher);
    },
    async verifyAccessToken(accessToken) {
      void accessToken;
      return { valid: true };
    },
  };
}