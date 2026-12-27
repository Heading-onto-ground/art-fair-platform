import { instagramPublicFeedEnabled } from "@/lib/discover/contentSource";
import { getDeletionLedger } from "./deletionLedger";
import type { PublicInstagramEmbed } from "./publicEmbeds";
import type { PublicSearchPost } from "./publicSearch";

type ConsentRow = {
  id: string;
  permalink: string;
  artistName: string;
  igUserId: string;
  publishedAt: Date | string;
  caption: string | null;
  hashtags: string[] | null;
};

export async function excludeHeldInstagramPosts<T extends { igUserId: string }>(
  posts: readonly T[],
  held?: (igUserId: string) => Promise<boolean>,
): Promise<Array<Omit<T, "igUserId">>> {
  if (posts.length === 0) return [];
  const cache = new Map<string, boolean>();
  if (!held) {
    const ledger = getDeletionLedger();
    const ids = Array.from(new Set(posts.map((post) => post.igUserId)));
    if (ledger.heldAmong) {
      const blocked = await ledger.heldAmong(ids);
      for (const id of ids) cache.set(id, blocked.has(id));
    } else {
      for (const id of ids) cache.set(id, await ledger.isHeld(id));
    }
  }
  const visible: Array<Omit<T, "igUserId">> = [];
  for (const post of posts) {
    if (!cache.has(post.igUserId)) cache.set(post.igUserId, await held!(post.igUserId));
    if (cache.get(post.igUserId)) continue;
    const rest = { ...post } as Omit<T, "igUserId"> & { igUserId?: string };
    delete rest.igUserId;
    visible.push(rest);
  }
  return visible;
}

/**
 * Consented posts from member connections. The public flag stays off until Meta
 * accepts this use, and an empty result is never replaced with a saved list.
 */
export async function loadConsentedInstagramPosts(artistKey?: string): Promise<PublicSearchPost[]> {
  if (!instagramPublicFeedEnabled()) return [];
  if (process.env.INSTAGRAM_STORE !== "sql") return [];
  try {
    const { prisma } = await import("@/lib/prisma");
    const rows = await prisma.$queryRawUnsafe(
      `SELECT m."externalMediaId" AS id,
              m.permalink,
              c."igUsername" AS "artistName",
              c."igUserId" AS "igUserId",
              m."publishedAt" AS "publishedAt",
              m.caption,
              m.hashtags
       FROM "InstagramMedia" m
       JOIN "InstagramConnection" c ON c.id = m."connectionId"
       JOIN "ArtistProfile" p ON p.id = m."artistProfileId"
       WHERE c.status = 'ACTIVE'
         AND c."artistProfileId" = m."artistProfileId"
         AND m.status = 'PUBLISHED'
         AND m.moderation = 'OK'
         AND m."consentedAt" IS NOT NULL
         AND m."publishReason" IS NOT NULL
         AND ($1::text IS NULL OR p.id = $1 OR p."artistId" = $1)
       ORDER BY m."publishedAt" DESC, m.id DESC
       LIMIT 500`,
      artistKey ?? null,
    ) as ConsentRow[];
    const posts = rows.map((row) => ({
      id: row.id,
      igUserId: row.igUserId,
      permalink: row.permalink,
      artistName: row.artistName,
      publishedAt: new Date(row.publishedAt).toISOString(),
      caption: row.caption ?? "",
      hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
      publicConsent: true as const,
      connectionActive: true as const,
    }));
    return excludeHeldInstagramPosts(posts);
  } catch {
    return [];
  }
}

/**
 * Keep independent curated posts, except when the connected artist manages the same
 * post and has withdrawn it, disconnected, or deleted the Instagram data.
 */
export async function filterCuratedInstagramPosts<T extends { permalink: string }>(posts: readonly T[]): Promise<T[]> {
  if (posts.length === 0 || process.env.INSTAGRAM_STORE !== "sql") return [...posts];
  try {
    const { prisma } = await import("@/lib/prisma");
    const { instagramPostKey } = await import("./deletionLedger");
    const keys = posts.map((post) => instagramPostKey(post.permalink));
    const rows = (await prisma.$queryRawUnsafe(
      `SELECT m.permalink, c."igUserId",
              (c.status='ACTIVE' AND c."artistProfileId"=m."artistProfileId"
               AND m.status='PUBLISHED' AND m.moderation='OK'
               AND m."consentedAt" IS NOT NULL AND m."publishReason" IS NOT NULL) AS visible
       FROM "InstagramMedia" m
       JOIN "InstagramConnection" c ON c.id=m."connectionId"
       WHERE EXISTS (
         SELECT 1 FROM unnest($1::text[]) AS k(code)
         WHERE strpos(m.permalink, '/' || k.code) > 0
       )`,
      keys,
    )) as Array<{ permalink: string; igUserId: string; visible: boolean }>;
    const ledger = getDeletionLedger();
    const blocked = new Set<string>();
    for (const row of rows) {
      const key = instagramPostKey(row.permalink);
      if (!keys.includes(key)) continue;
      if (!row.visible || await ledger.isHeld(row.igUserId)) blocked.add(key);
    }
    const deleted = ledger.deletedPermalinksAmong
      ? await ledger.deletedPermalinksAmong(posts.map((p) => p.permalink))
      : new Set<string>();
    return posts.filter((p) => !blocked.has(instagramPostKey(p.permalink)) && !deleted.has(p.permalink));
  } catch {
    // If consent cannot be checked, do not re-expose a possibly withdrawn post.
    return [];
  }
}

export function toPublicEmbeds(posts: readonly PublicSearchPost[]): PublicInstagramEmbed[] {
  return posts.map((post) => ({
    id: post.id,
    permalink: post.permalink,
    artistName: post.artistName,
    publishedAt: post.publishedAt,
  }));
}
