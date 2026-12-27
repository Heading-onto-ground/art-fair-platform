/**
 * Instagram sync domain types (V6 prototype).
 * No network or database access in lib/instagram/* except where a file says so.
 */

/** Fields requested from GET /<IG_ID>/media on graph.instagram.com. */
export const IG_MEDIA_FIELDS =
  "id,caption,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url,children{id,media_type,media_url,thumbnail_url}";

export type IgMediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";

export type IgGraphChild = {
  id: string;
  media_type: IgMediaType;
  media_url?: string;
  thumbnail_url?: string;
};

export type IgGraphMedia = {
  id: string;
  caption?: string;
  media_type: IgMediaType;
  media_product_type?: "FEED" | "REELS" | "STORY" | "AD";
  permalink: string;
  /** ISO 8601 UTC, e.g. 2019-09-26T22:36:43+0000. This is the original publish time. */
  timestamp: string;
  media_url?: string;
  thumbnail_url?: string;
  children?: { data: IgGraphChild[] };
};

export type IgMediaPage = {
  data: IgGraphMedia[];
  paging?: { next?: string; cursors?: { after?: string } };
};

export type SyncMode = "PRIVATE" | "SELECTED_ONLY" | "TAGGED" | "ALL_NEW" | "AUTO_PUBLIC";

export const DEFAULT_SYNC_MODE: SyncMode = "SELECTED_ONLY";

export type ConnectionStatus = "ACTIVE" | "DISCONNECTED" | "TOKEN_EXPIRED" | "REVOKED";

/**
 * Lifecycle of one imported media row.
 * CANDIDATE  - fetched, private, waiting for the artist to choose.
 * PUBLISHED  - artist consented; visible in Discover while the connection is ACTIVE.
 * HIDDEN     - artist (or moderation) hid it; kept privately.
 * SOURCE_REMOVED - gone from Instagram; never shown, content fields purged.
 * DISCONNECTED   - connection ended; never shown, content fields purged.
 */
export type MediaStatus =
  | "CANDIDATE"
  | "PUBLISHED"
  | "HIDDEN"
  | "SOURCE_REMOVED"
  | "DISCONNECTED";

export type ModerationState = "OK" | "REPORTED" | "BLOCKED";

/** Why an item is public. TAG and AUTO come from a setting the artist consented to. */
export type PublishReason = "ARTIST_SELECTED" | "TAG_RULE" | "AUTO_NEW";

export type SyncedMediaRow = {
  id: string;
  connectionId: string;
  artistProfileId: string;
  externalMediaId: string;
  permalink: string;
  /** Original Instagram timestamp. Never the import date. */
  publishedAt: Date;
  mediaType: IgMediaType;
  caption: string | null;
  hashtags: string[];
  /** Signed CDN URLs expire. Treat as a short-lived cache, not as storage. */
  mediaUrlCache: string | null;
  mediaUrlFetchedAt: Date | null;
  childUrlCache: string[];
  status: MediaStatus;
  moderation: ModerationState;
  publishReason: PublishReason | null;
  consentedAt: Date | null;
  lastSyncedAt: Date;
  /** Artwork created when the artist promotes this post to Selected Works. */
  promotedArtworkId: string | null;
  promotionKind: PromotionKind | null;
};

/**
 * ARTIST_UPLOADED_ORIGINAL - artist attached their own original file; independent of Instagram.
 * INSTAGRAM_REFERENCE      - points at the Instagram post; must disappear when the post or connection does.
 */
export type PromotionKind = "ARTIST_UPLOADED_ORIGINAL" | "INSTAGRAM_REFERENCE";

export type ConnectionRow = {
  id: string;
  artistProfileId: string;
  igUserId: string;
  igUsername: string;
  accountType: "Business" | "Media_Creator";
  status: ConnectionStatus;
  syncMode: SyncMode;
  /** Tags used by TAGGED mode, normalized and lower-case. */
  syncTags: string[];
  /** AUTO_PUBLIC and ALL_NEW publish only posts at or after this moment. Backfill stays private. */
  autoSyncSince: Date | null;
  connectedAt: Date;
  lastSyncAt: Date | null;
};
