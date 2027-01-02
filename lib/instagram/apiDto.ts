import { autoSyncEnabled, nextSyncAt } from "./autoSync";
import { instagramMockOAuthEnabled } from "./config";
import type { StoredConnection, StoredMedia } from "./store/types";
import { toConnectionRow, toSyncedRow } from "./mappers";
import { mediaExposure } from "./publication";

export function publicConnectionStatus(conn: StoredConnection | null) {
  if (!conn) {
    return {
      connected: false,
      mockMode: instagramMockOAuthEnabled(),
    };
  }
  const now = Date.now();
  const expiresAt = conn.tokenExpiresAt?.getTime() ?? null;
  return {
    connected: conn.status === "ACTIVE",
    mockMode: instagramMockOAuthEnabled(),
    status: conn.status,
    username: conn.igUsername,
    accountType: conn.accountType,
    syncMode: conn.syncMode,
    syncTags: conn.syncTags,
    autoSyncSince: conn.autoSyncSince?.toISOString() ?? null,
    lastSyncAt: conn.lastSyncAt?.toISOString() ?? null,
    lastSyncError: conn.lastSyncError,
    schedule: autoSyncEnabled() ? "on" : "off",
    nextSyncAt: autoSyncEnabled() ? nextSyncAt(conn, new Date())?.toISOString() ?? null : null,
    tokenExpiresAt: conn.tokenExpiresAt?.toISOString() ?? null,
    tokenExpired: conn.status === "TOKEN_EXPIRED" || (expiresAt != null && expiresAt <= now),
    connectedAt: conn.connectedAt.toISOString(),
  };
}

export function publicMediaItem(conn: StoredConnection, row: StoredMedia) {
  const exposure = mediaExposure(toSyncedRow(row), toConnectionRow(conn));
  return {
    id: row.id,
    externalMediaId: row.externalMediaId,
    permalink: row.permalink,
    publishedAt: row.publishedAt.toISOString(),
    mediaType: row.mediaType,
    caption: row.caption,
    hashtags: row.hashtags,
    thumbnailUrl: row.mediaUrlCache,
    childUrls: row.childUrlCache,
    status: row.status,
    portfolioReference: row.promotionKind === "INSTAGRAM_REFERENCE",
    exposure,
  };
}