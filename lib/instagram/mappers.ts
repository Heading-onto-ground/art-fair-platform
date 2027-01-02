import type { ConnectionRow, SyncedMediaRow } from "./types";
import type { StoredConnection, StoredMedia } from "./store/types";

export function toConnectionRow(c: StoredConnection): ConnectionRow {
  return {
    id: c.id,
    artistProfileId: c.artistProfileId,
    igUserId: c.igUserId,
    igUsername: c.igUsername,
    accountType: c.accountType,
    status: c.status,
    syncMode: c.syncMode,
    syncTags: c.syncTags,
    autoSyncSince: c.autoSyncSince,
    connectedAt: c.connectedAt,
    lastSyncAt: c.lastSyncAt,
  };
}

export function toSyncedRow(m: StoredMedia): SyncedMediaRow {
  return {
    id: m.id,
    connectionId: m.connectionId,
    artistProfileId: m.artistProfileId,
    externalMediaId: m.externalMediaId,
    permalink: m.permalink,
    publishedAt: m.publishedAt,
    mediaType: m.mediaType,
    caption: m.caption,
    hashtags: m.hashtags,
    mediaUrlCache: m.mediaUrlCache,
    mediaUrlFetchedAt: m.mediaUrlFetchedAt,
    childUrlCache: m.childUrlCache,
    status: m.status,
    moderation: m.moderation,
    publishReason: m.publishReason,
    consentedAt: m.consentedAt,
    lastSyncedAt: m.lastSyncedAt,
    promotedArtworkId: m.promotedArtworkId,
    promotionKind: m.promotionKind,
  };
}

export function fromSyncedRow(m: SyncedMediaRow, importedAt: Date): StoredMedia {
  return {
    id: m.id,
    connectionId: m.connectionId,
    artistProfileId: m.artistProfileId,
    externalMediaId: m.externalMediaId,
    permalink: m.permalink,
    publishedAt: m.publishedAt,
    mediaType: m.mediaType,
    caption: m.caption,
    hashtags: m.hashtags,
    mediaUrlCache: m.mediaUrlCache,
    mediaUrlFetchedAt: m.mediaUrlFetchedAt,
    childUrlCache: m.childUrlCache,
    status: m.status,
    moderation: m.moderation,
    publishReason: m.publishReason,
    consentedAt: m.consentedAt,
    importedAt,
    lastSyncedAt: m.lastSyncedAt,
    promotedArtworkId: m.promotedArtworkId,
    promotionKind: m.promotionKind,
  };
}