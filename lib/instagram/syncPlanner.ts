import { normalizeHashtag } from "@/lib/hashtags";
import { mapGraphMedia, type MappedMedia } from "./mapMedia";
import type {
  ConnectionRow,
  IgGraphMedia,
  PublishReason,
  SyncedMediaRow,
} from "./types";

/** CDN URLs are signed and expire. Refresh the cache before this age. */
export const MEDIA_URL_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Public visibility is the only gate Discover uses.
 * A post is visible only when every condition holds; nothing else (likes, followers, import date) matters.
 */
export function isPubliclyVisible(row: SyncedMediaRow, connection: ConnectionRow): boolean {
  return (
    connection.status === "ACTIVE" &&
    row.status === "PUBLISHED" &&
    row.moderation === "OK" &&
    row.consentedAt !== null &&
    row.publishReason !== null
  );
}

export function needsMediaRefresh(row: SyncedMediaRow, now: Date): boolean {
  if (!row.mediaUrlCache || !row.mediaUrlFetchedAt) return true;
  return now.getTime() - row.mediaUrlFetchedAt.getTime() > MEDIA_URL_TTL_MS;
}

export type SyncPlan = {
  toCreate: Array<{ media: MappedMedia; status: "CANDIDATE" | "PUBLISHED"; publishReason: PublishReason | null }>;
  toUpdate: Array<{ rowId: string; media: MappedMedia }>;
  /** Present only when the fetch covered the whole account, so absence means deletion. */
  toMarkSourceRemoved: string[];
  unchanged: string[];
  skipped: Array<{ externalMediaId: string; reason: string }>;
  duplicatesInBatch: string[];
};

export type PlanInput = {
  connection: ConnectionRow;
  existing: SyncedMediaRow[];
  fetched: IgGraphMedia[];
  /** True only when pagination reached the end without error or page cap. */
  fetchComplete: boolean;
  /** Posts the artist ticked in the preview. Only used in SELECTED_ONLY. */
  selectedExternalIds?: string[];
};

function decide(
  media: MappedMedia,
  connection: ConnectionRow,
  selected: Set<string>,
): { status: "CANDIDATE" | "PUBLISHED"; publishReason: PublishReason | null } {
  if (connection.syncMode === "PRIVATE") {
    return { status: "CANDIDATE", publishReason: null };
  }
  if (selected.has(media.externalMediaId)) {
    return { status: "PUBLISHED", publishReason: "ARTIST_SELECTED" };
  }
  if (connection.syncMode === "TAGGED" && connection.syncTags.length > 0) {
    const wanted = new Set(connection.syncTags.map(normalizeHashtag));
    if (media.hashtags.some((t) => wanted.has(t))) {
      return { status: "PUBLISHED", publishReason: "TAG_RULE" };
    }
  }
  if ((connection.syncMode === "ALL_NEW" || connection.syncMode === "AUTO_PUBLIC") && connection.autoSyncSince) {
    // Backfill is never auto-published; only posts from the opt-in moment onward.
    if (media.publishedAt.getTime() >= connection.autoSyncSince.getTime()) {
      return { status: "PUBLISHED", publishReason: "AUTO_NEW" };
    }
  }
  return { status: "CANDIDATE", publishReason: null };
}

function sameContent(row: SyncedMediaRow, media: MappedMedia): boolean {
  return (
    row.caption === media.caption &&
    row.permalink === media.permalink &&
    row.publishedAt.getTime() === media.publishedAt.getTime()
  );
}

function samePreview(row: SyncedMediaRow, media: MappedMedia): boolean {
  if ((row.mediaUrlCache ?? null) !== (media.mediaUrl ?? null)) return false;
  const stored = row.childUrlCache ?? [];
  const next = media.childUrls ?? [];
  return stored.length === next.length && stored.every((url, index) => url === next[index]);
}

export function planSync(input: PlanInput): SyncPlan {
  const { connection, existing, fetched, fetchComplete } = input;
  const selected = new Set(input.selectedExternalIds ?? []);
  const byExternal = new Map(existing.map((r) => [r.externalMediaId, r]));

  const plan: SyncPlan = {
    toCreate: [],
    toUpdate: [],
    toMarkSourceRemoved: [],
    unchanged: [],
    skipped: [],
    duplicatesInBatch: [],
  };

  const seen = new Set<string>();
  for (const raw of fetched) {
    if (raw?.id && seen.has(raw.id)) {
      plan.duplicatesInBatch.push(raw.id);
      continue;
    }
    if (raw?.id) seen.add(raw.id);

    const mapped = mapGraphMedia(raw);
    if (!mapped.ok) {
      plan.skipped.push({ externalMediaId: raw?.id ?? "unknown", reason: mapped.reason });
      continue;
    }
    const row = byExternal.get(mapped.media.externalMediaId);
    if (!row) {
      plan.toCreate.push({ media: mapped.media, ...decide(mapped.media, connection, selected) });
    } else if (row.status === "DISCONNECTED") {
      // A fresh authorization imports the post again as a private candidate.
      plan.toUpdate.push({ rowId: row.id, media: mapped.media });
    } else if (row.status === "SOURCE_REMOVED") {
      // Content fields were purged; a reappearing post must be re-selected through a fresh preview.
      plan.skipped.push({ externalMediaId: row.externalMediaId, reason: "PURGED_REQUIRES_RESELECT" });
    } else if (sameContent(row, mapped.media) && samePreview(row, mapped.media)) {
      plan.unchanged.push(row.id);
    } else {
      plan.toUpdate.push({ rowId: row.id, media: mapped.media });
    }
  }

  if (fetchComplete) {
    for (const row of existing) {
      if (row.status === "SOURCE_REMOVED" || row.status === "DISCONNECTED") continue;
      if (!seen.has(row.externalMediaId)) plan.toMarkSourceRemoved.push(row.id);
    }
  }
  return plan;
}

/** Content fields that must not outlive the source post or the connection. */
export function purgedFields(): Pick<
  SyncedMediaRow,
  "caption" | "hashtags" | "mediaUrlCache" | "mediaUrlFetchedAt" | "childUrlCache"
> {
  return { caption: null, hashtags: [], mediaUrlCache: null, mediaUrlFetchedAt: null, childUrlCache: [] };
}

export type DisconnectEffect = {
  mediaRowsToPurge: string[];
  /** Artworks that referenced Instagram content and must leave the public portfolio. */
  artworksToUnpublish: string[];
  /** Artworks the artist uploaded themselves; they stay. */
  artworksToKeep: string[];
};

export function planDisconnect(rows: SyncedMediaRow[]): DisconnectEffect {
  const effect: DisconnectEffect = { mediaRowsToPurge: [], artworksToUnpublish: [], artworksToKeep: [] };
  for (const row of rows) {
    if (row.status !== "SOURCE_REMOVED" && row.status !== "DISCONNECTED") {
      effect.mediaRowsToPurge.push(row.id);
    }
    if (row.promotedArtworkId) {
      if (row.promotionKind === "ARTIST_UPLOADED_ORIGINAL") effect.artworksToKeep.push(row.promotedArtworkId);
      else effect.artworksToUnpublish.push(row.promotedArtworkId);
    }
  }
  return effect;
}
