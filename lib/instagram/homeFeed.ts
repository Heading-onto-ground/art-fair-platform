import { MEDIA_URL_TTL_MS } from "@/lib/instagram/syncPlanner";

/**
 * Home and Discover candidates. Likes, followers, and import time are absent
 * so they cannot affect the order.
 */
export type InstagramFeedCandidate = {
  id: string;
  artistId: string;
  artistName: string;
  publishedAt: Date;
  status: string;
  moderation: string;
  publishReason: string | null;
  consentedAt: Date | null;
  connectionStatus: string;
  permalink: string;
  confirmedTitle: string | null;
  mediaUrlCache: string | null;
  mediaUrlFetchedAt: Date | null;
};

export type InstagramFeedCard = {
  id: string;
  artistId: string;
  artistName: string;
  publishedAt: Date;
  permalink: string;
  title: string | null;
};

const HOME_LIMIT = 12;

export function isolatedInstagramFeedAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview") return false;
  return env.INSTAGRAM_ISOLATED_FEED_PREVIEW === "1";
}

function eligible(row: InstagramFeedCandidate): boolean {
  return (
    row.connectionStatus === "ACTIVE" &&
    row.status === "PUBLISHED" &&
    row.moderation === "OK" &&
    row.consentedAt !== null &&
    (row.publishReason === "ARTIST_SELECTED" || row.publishReason === "TAG_RULE" || row.publishReason === "AUTO_NEW")
  );
}

function byNewest(a: InstagramFeedCandidate, b: InstagramFeedCandidate): number {
  const delta = b.publishedAt.getTime() - a.publishedAt.getTime();
  if (delta !== 0) return delta;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

function toCard(row: InstagramFeedCandidate): InstagramFeedCard {
  const title = String(row.confirmedTitle || "").replace(/\s+/g, " ").trim();
  return {
    id: row.id,
    artistId: row.artistId,
    artistName: row.artistName,
    publishedAt: row.publishedAt,
    permalink: row.permalink,
    title: title || null,
  };
}

/**
 * Newest Instagram post first, then one work at a time from each artist.
 * A single artist still keeps every selected work. Several artists cannot
 * fill the row before anyone else appears.
 */
export function selectInstagramHomeWorks(rows: readonly InstagramFeedCandidate[], limit = HOME_LIMIT): InstagramFeedCard[] {
  const groups = new Map<string, InstagramFeedCandidate[]>();
  for (const row of rows) {
    if (!eligible(row)) continue;
    const list = groups.get(row.artistId) ?? [];
    list.push(row);
    groups.set(row.artistId, list);
  }
  const queues = [...groups.values()].map((list) => list.slice().sort(byNewest));
  queues.sort((a, b) => byNewest(a[0], b[0]));
  const cursor = queues.map(() => 0);
  const chosen: InstagramFeedCandidate[] = [];
  while (chosen.length < limit) {
    let took = false;
    for (let index = 0; index < queues.length && chosen.length < limit; index += 1) {
      const at = cursor[index];
      if (at >= queues[index].length) continue;
      chosen.push(queues[index][at]);
      cursor[index] = at + 1;
      took = true;
    }
    if (!took) break;
  }
  return chosen.map(toCard);
}

/** A short-lived CDN address for an isolated check. Never a stored copy of the file. */
export function isolatedPreviewImage(row: InstagramFeedCandidate, now = new Date()): string | null {
  if (!row.mediaUrlCache || !row.mediaUrlFetchedAt) return null;
  if (now.getTime() - row.mediaUrlFetchedAt.getTime() > MEDIA_URL_TTL_MS) return null;
  try {
    const url = new URL(row.mediaUrlCache);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (!host.endsWith(".cdninstagram.com") && !host.endsWith(".fbcdn.net")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
