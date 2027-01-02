import type { InstagramRuntimeConfig } from "../config";
import type { InstagramAuthProvider, OAuthAuthorizeParams, OAuthTokenResult } from "./types";
import {
  FACEBOOK_OAUTH_DIALOG_URL,
  graphFacebookUrl,
  META_GRAPH_API_VERSION,
} from "../unified/constants";
import { createMockGraph, makeMockPost } from "../mockGraph";
import {
  debugAccessToken,
  fetchUnifiedLoginMediaPage,
  type GraphHttp,
} from "./graphClients";
import type { IgGraphMedia } from "../types";

type UnifiedTokenJson = {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
};

export function createUnifiedLoginProvider(
  config: InstagramRuntimeConfig,
  http?: GraphHttp,
): InstagramAuthProvider {
  if (!config.configId) throw new Error("instagram_config_id_missing");
  const fetcher = http ?? { fetch: (input, init) => fetch(input, init) };

  return {
    kind: "unified_login",
    buildAuthorizeUrl(params: OAuthAuthorizeParams) {
      const u = new URL(FACEBOOK_OAUTH_DIALOG_URL);
      u.searchParams.set("client_id", params.clientId);
      u.searchParams.set("redirect_uri", params.redirectUri);
      u.searchParams.set("state", params.state);
      u.searchParams.set("config_id", config.configId!);
      u.searchParams.set("response_type", "code");
      // Official Unified Login URL. Without this, an existing Facebook session continues as that account.
      u.searchParams.set("prompt", "login");
      // Documented for Business Integration System User configs (JS SDK).
      u.searchParams.set("override_default_response_type", "true");
      return u.toString();
    },
    async exchangeAuthorizationCode(code: string, redirectUri: string): Promise<OAuthTokenResult> {
      if (config.mockOAuth) {
        return mockUnifiedExchange(code);
      }
      const url = new URL(graphFacebookUrl("/oauth/access_token"));
      url.searchParams.set("client_id", config.appId);
      url.searchParams.set("client_secret", config.appSecret);
      url.searchParams.set("code", code);
      url.searchParams.set("redirect_uri", redirectUri);
      const res = await fetcher.fetch(url.toString(), { method: "GET" });
      if (!res.ok) throw new Error("unified_token_exchange_failed");
      const data = (await res.json()) as UnifiedTokenJson;
      if (!data.access_token) throw new Error("unified_token_invalid");
      const now = new Date();
      const accounts = await discoverUnifiedInstagramAccounts(fetcher, data.access_token);
      const primary = accounts[0];
      if (!primary) throw new Error("unified_no_ig_account");
      return {
        accessToken: data.access_token,
        expiresAt:
          typeof data.expires_in === "number" && data.expires_in > 0
            ? new Date(now.getTime() + data.expires_in * 1000)
            : null,
        tokenIssuedAt: now,
        igUserId: primary.igUserId,
        igUsername: primary.igUsername,
        accountType: primary.accountType === "BUSINESS" ? "Business" : "Media_Creator",
        clientBusinessId: primary.clientBusinessId ?? null,
        metaUserId: primary.metaUserId ?? null,
      };
    },
    shouldRefreshToken(connection, now) {
      // System User tokens configured as non-expiring must not use Instagram Login refresh.
      if (connection.tokenExpiresAt === null) return false;
      if (!connection.tokenExpiresAt || !connection.tokenIssuedAt) return false;
      return connection.tokenExpiresAt.getTime() <= now.getTime();
    },
    discoverAuthorizedInstagramAccounts: (accessToken) => discoverUnifiedInstagramAccounts(fetcher, accessToken),
    async fetchMediaPage(accessToken, igUserId, after) {
      if (config.mockOAuth) {
        return mockUnifiedMedia(igUserId);
      }
      return fetchUnifiedLoginMediaPage(accessToken, igUserId, after, fetcher);
    },
    async verifyAccessToken(accessToken) {
      if (config.mockOAuth) return { valid: true, igUserId: "mock_ig_unified" };
      const appToken = `${config.appId}|${config.appSecret}`;
      return debugAccessToken(accessToken, appToken, fetcher);
    },
  };
}

function mockUnifiedExchange(code: string): OAuthTokenResult {
  if (code !== "mock_unified_success" && code !== "mock_oauth_success" && !code.startsWith("mock_")) {
    throw new Error("invalid_mock_code");
  }
  const now = new Date();
  const username = code.includes("1wh13") ? "1wh13" : "mock_unified_artist";
  const igUserId = username === "1wh13" ? "17841438818770705" : `mock_ig_${username}`;
  return {
    accessToken: `mock_unified_system_token_${username}`,
    expiresAt: null,
    tokenIssuedAt: now,
    igUserId,
    igUsername: username,
    accountType: "Media_Creator",
    clientBusinessId: "mock_client_business_1",
  };
}

async function mockUnifiedMedia(igUserId: string): Promise<{ data: IgGraphMedia[]; next?: string }> {
  const posts = Array.from({ length: 8 }, (_, i) =>
    makeMockPost(i, { caption: `Unified mock ${igUserId} #drawing` }),
  );
  const graph = createMockGraph(posts, 4);
  const page = await graph.fetchPage();
  return { data: page.data, next: page.paging?.cursors?.after };
}

type DiscoveredAccount = {
  metaUserId?: string | null;
  igUserId: string;
  igUsername: string;
  accountType?: string;
  clientBusinessId?: string | null;
};

/**
 * System User discovery (Meta Instagram API with Unified Login, fetched 2026-12-01):
 * GET /me/assigned_instagram_accounts?fields=id,username
 * Page-linked fallback: GET /me/accounts?fields=instagram_business_account{id,username}
 * Never treat /me.id as an Instagram professional account id.
 */
async function discoverUnifiedInstagramAccounts(
  fetcher: GraphHttp,
  accessToken: string,
): Promise<DiscoveredAccount[]> {
  const meUrl = new URL(graphFacebookUrl("/me"));
  meUrl.searchParams.set("fields", "id,name,client_business_id");
  meUrl.searchParams.set("access_token", accessToken);
  const meRes = await fetcher.fetch(meUrl.toString());
  if (!meRes.ok) throw new Error("unified_me_failed");
  const me = (await meRes.json()) as { id?: string; name?: string; client_business_id?: string };

  const accounts: DiscoveredAccount[] = [];
  const assignedUrl = new URL(graphFacebookUrl("/me/assigned_instagram_accounts"));
  assignedUrl.searchParams.set("fields", "id,username");
  assignedUrl.searchParams.set("access_token", accessToken);
  const assignedRes = await fetcher.fetch(assignedUrl.toString());
  if (assignedRes.ok) {
    const body = (await assignedRes.json()) as { data?: Array<{ id?: string; username?: string }> };
    for (const ig of body.data ?? []) {
      if (ig.id && ig.username) {
        accounts.push({
          igUserId: ig.id,
          igUsername: ig.username,
          clientBusinessId: me.client_business_id ?? null,
          metaUserId: me.id ? String(me.id) : null,
        });
      }
    }
  }

  if (accounts.length === 0) {
    const igAccountsUrl = new URL(graphFacebookUrl("/me/accounts"));
    igAccountsUrl.searchParams.set("fields", "instagram_business_account{id,username}");
    igAccountsUrl.searchParams.set("access_token", accessToken);
    const igRes = await fetcher.fetch(igAccountsUrl.toString());
    if (igRes.ok) {
      const body = (await igRes.json()) as {
        data?: Array<{ instagram_business_account?: { id?: string; username?: string } }>;
      };
      for (const row of body.data ?? []) {
        const ig = row.instagram_business_account;
        if (ig?.id && ig?.username) {
          accounts.push({
            igUserId: ig.id,
            igUsername: ig.username,
            clientBusinessId: me.client_business_id ?? null,
          metaUserId: me.id ? String(me.id) : null,
          });
        }
      }
    }
  }

  return accounts;
}