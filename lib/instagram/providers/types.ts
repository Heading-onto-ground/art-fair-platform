import type { IgGraphMedia } from "../types";

/** Which Meta login product starts the OAuth redirect. */
export type InstagramLoginProviderKind = "instagram_login" | "unified_login";

export type OAuthAuthorizeParams = {
  clientId: string;
  redirectUri: string;
  state: string;
};

export type OAuthTokenResult = {
  accessToken: string;
  /** Null when the token is documented as non-expiring (e.g. some System User tokens). */
  expiresAt: Date | null;
  tokenIssuedAt: Date;
  igUserId: string;
  igUsername: string;
  accountType: "Business" | "Media_Creator";
  /** Unified Login may return client business metadata; stored only server-side if present. */
  clientBusinessId?: string | null;
  metaUserId?: string | null;
};

export type InstagramAuthProvider = {
  kind: InstagramLoginProviderKind;
  buildAuthorizeUrl(params: OAuthAuthorizeParams): string;
  exchangeAuthorizationCode(code: string, redirectUri: string): Promise<OAuthTokenResult>;
  shouldRefreshToken(connection: { tokenExpiresAt: Date | null; tokenIssuedAt: Date | null }, now: Date): boolean;
  discoverAuthorizedInstagramAccounts(accessToken: string): Promise<
    Array<{ igUserId: string; igUsername: string; accountType?: string }>
  >;
  fetchMediaPage(
    accessToken: string,
    igUserId: string,
    after?: string,
  ): Promise<{ data: IgGraphMedia[]; next?: string }>;
  verifyAccessToken(accessToken: string): Promise<{ valid: boolean; igUserId?: string }>;
};