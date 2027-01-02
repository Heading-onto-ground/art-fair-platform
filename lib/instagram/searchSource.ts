import type { PublicSearchPost } from "./publicSearch";

/**
 * Rows already read from InstagramMedia for member connections.
 * An empty list stays empty. There is no saved catalog to put back.
 */
export type StoredSearchRow = {
  externalMediaId: string;
  permalink: string;
  artistName: string;
  artistProfileId: string;
  publishedAt: Date;
  caption: string | null;
  hashtags: string[];
  status: string;
  moderation: string;
  consentedAt: Date | null;
  publishReason: string | null;
  connectionStatus: string;
};

export function databaseSearchPosts(rows: readonly StoredSearchRow[]): PublicSearchPost[] {
  return rows.flatMap((row) => {
    const visible =
      row.connectionStatus === "ACTIVE" &&
      row.status === "PUBLISHED" &&
      row.moderation === "OK" &&
      row.consentedAt !== null &&
      row.publishReason !== null;
    if (!visible) return [];
    return [
      {
        id: row.externalMediaId,
        permalink: row.permalink,
        artistName: row.artistName,
        publishedAt: row.publishedAt.toISOString(),
        caption: row.caption ?? "",
        hashtags: row.hashtags,
        publicConsent: true,
        connectionActive: true,
      },
    ];
  });
}

/** Private rows stay with their owner. Public search only receives the visible list above. */
export function postsOwnedBy(rows: readonly StoredSearchRow[], artistProfileId: string): StoredSearchRow[] {
  return rows.filter((row) => row.artistProfileId === artistProfileId);
}
