import { purgedFields, type SyncPlan } from "./syncPlanner";
import type { ConnectionRow, SyncedMediaRow } from "./types";

/**
 * Pure reference implementation of what a DB writer must do with a SyncPlan.
 * The real store should do the same inside one transaction, protected by
 * UNIQUE(connectionId, externalMediaId) so concurrent runs cannot create duplicates.
 */
export function applyPlan(
  rows: SyncedMediaRow[],
  plan: SyncPlan,
  connection: ConnectionRow,
  now: Date,
  newId: () => string,
): SyncedMediaRow[] {
  const next = rows.map((r) => ({ ...r }));
  const byId = new Map(next.map((r) => [r.id, r]));
  const byExternal = new Map(next.map((r) => [r.externalMediaId, r]));

  for (const c of plan.toCreate) {
    if (byExternal.has(c.media.externalMediaId)) continue; // unique-constraint guard
    const row: SyncedMediaRow = {
      id: newId(),
      connectionId: connection.id,
      artistProfileId: connection.artistProfileId,
      externalMediaId: c.media.externalMediaId,
      permalink: c.media.permalink,
      publishedAt: c.media.publishedAt,
      mediaType: c.media.mediaType,
      caption: c.media.caption,
      hashtags: c.media.hashtags,
      mediaUrlCache: c.media.mediaUrl,
      mediaUrlFetchedAt: c.media.mediaUrl ? now : null,
      childUrlCache: c.media.childUrls,
      status: c.status,
      moderation: "OK",
      publishReason: c.publishReason,
      consentedAt: c.status === "PUBLISHED" ? now : null,
      lastSyncedAt: now,
      promotedArtworkId: null,
      promotionKind: null,
    };
    next.push(row);
    byExternal.set(row.externalMediaId, row);
  }

  for (const u of plan.toUpdate) {
    const row = byId.get(u.rowId);
    if (!row) continue;
    row.caption = u.media.caption;
    row.hashtags = u.media.hashtags;
    row.permalink = u.media.permalink;
    row.publishedAt = u.media.publishedAt; // original timestamp, still never the import date
    row.mediaUrlCache = u.media.mediaUrl;
    row.mediaUrlFetchedAt = u.media.mediaUrl ? now : null;
    row.childUrlCache = u.media.childUrls;
    row.lastSyncedAt = now;
    if (row.status === "DISCONNECTED") {
      row.status = "CANDIDATE";
      row.publishReason = null;
      row.consentedAt = null;
      if (row.promotionKind === "INSTAGRAM_REFERENCE") {
        row.promotionKind = null;
        row.promotedArtworkId = null;
      }
    }
  }

  for (const id of plan.toMarkSourceRemoved) {
    const row = byId.get(id);
    if (!row) continue;
    Object.assign(row, purgedFields());
    row.status = "SOURCE_REMOVED";
    row.publishReason = null;
    row.consentedAt = null;
    row.lastSyncedAt = now;
  }

  for (const id of plan.unchanged) {
    const row = byId.get(id);
    if (row) row.lastSyncedAt = now;
  }
  return next;
}

/** Disconnect: purge Instagram-derived content and make nothing public. */
export function applyDisconnect(rows: SyncedMediaRow[], now: Date): SyncedMediaRow[] {
  return rows.map((r) => {
    if (r.status === "SOURCE_REMOVED" || r.status === "DISCONNECTED") return r;
    return { ...r, ...purgedFields(), status: "DISCONNECTED" as const, lastSyncedAt: now };
  });
}
