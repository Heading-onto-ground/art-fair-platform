import { mayExposeInstagramOnSurface } from "@/lib/instagram/publication";
import { excludeHeldInstagramPosts } from "@/lib/instagram/publicFeed";

/**
 * Selected Works is a read model. A ROB upload stays on Artwork.
 * An Instagram post stays on InstagramMedia and is shown through the official embed.
 * This module never copies a CDN image address onto Artwork.
 */
export type InstagramPortfolioRow = {
  id: string;
  artistId: string;
  permalink: string;
  artistName: string;
  caption: string;
  publishedAt: string;
  status: string;
  promotionKind: string | null;
  connectionStatus: string;
  consented: boolean;
  moderation: string;
  promotedArtworkId: string | null;
  held: boolean;
};

export type InstagramSelectedCard = {
  source: "instagram";
  id: string;
  permalink: string;
  embedUrl: string;
  artistName: string;
  caption: string;
  publishedAt: string;
};

const EMBED_PATH = /^\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/$/;

/** Official Instagram embed URL. Any other host, including a CDN host, is rejected. */
export function officialInstagramEmbedUrl(permalink: string): string | null {
  let url: URL;
  try {
    url = new URL(permalink);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "www.instagram.com") return null;
  const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  if (!EMBED_PATH.test(path)) return null;
  return `https://www.instagram.com${path}embed/`;
}

export function selectInstagramPortfolioWorks(
  rows: readonly InstagramPortfolioRow[],
  opts: { artistId: string; nativeArtworkIds: readonly string[] },
): InstagramSelectedCard[] {
  const native = new Set(opts.nativeArtworkIds);
  const seen = new Set<string>();
  const chosen: InstagramSelectedCard[] = [];
  for (const row of rows) {
    if (row.artistId !== opts.artistId) continue;
    if (row.held || row.connectionStatus !== "ACTIVE") continue;
    if (row.status !== "PUBLISHED" || row.promotionKind !== "INSTAGRAM_REFERENCE") continue;
    if (!row.consented || row.moderation !== "OK") continue;
    if (row.promotedArtworkId && native.has(row.promotedArtworkId)) continue;
    if (seen.has(row.id)) continue;
    const embedUrl = officialInstagramEmbedUrl(row.permalink);
    if (!embedUrl) continue;
    seen.add(row.id);
    const page = new URL(embedUrl);
    page.pathname = page.pathname.replace(/embed\/$/, "");
    page.search = "";
    chosen.push({
      source: "instagram",
      id: row.id,
      permalink: page.toString(),
      embedUrl,
      artistName: row.artistName,
      caption: row.caption,
      publishedAt: row.publishedAt,
    });
  }
  chosen.sort((a, b) => {
    if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
  return chosen;
}

type QueryRow = {
  id: string;
  permalink: string;
  artistName: string;
  igUserId: string;
  publishedAt: Date | string;
  caption: string | null;
  promotionKind: string | null;
  promotedArtworkId: string | null;
  status: string;
  connectionStatus: string;
  consentedAt: Date | string | null;
  moderation: string;
  artistId: string;
};

/**
 * Published portfolio references for one artist.
 * Returns nothing when the public-feed switches are off, the store is not SQL,
 * or the Instagram tables are not present. Native Selected Works stay untouched.
 */
export async function loadSelectedInstagramWorks(
  artistKey: string,
  nativeArtworkIds: readonly string[] = [],
): Promise<InstagramSelectedCard[]> {
  if (!artistKey || !mayExposeInstagramOnSurface("artist_profile")) return [];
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
              m."promotionKind" AS "promotionKind",
              m."promotedArtworkId" AS "promotedArtworkId",
              m.status,
              c.status AS "connectionStatus",
              m."consentedAt" AS "consentedAt",
              m.moderation,
              p.id AS "artistId"
       FROM "InstagramMedia" m
       JOIN "InstagramConnection" c ON c.id = m."connectionId"
       JOIN "ArtistProfile" p ON p.id = m."artistProfileId"
       WHERE m."promotionKind" = 'INSTAGRAM_REFERENCE'
         AND m.status = 'PUBLISHED'
         AND c.status = 'ACTIVE'
         AND c."artistProfileId" = m."artistProfileId"
         AND m."consentedAt" IS NOT NULL
         AND m."publishReason" IS NOT NULL
         AND m.moderation = 'OK'
         AND ($1::text IS NULL OR p.id = $1 OR p."artistId" = $1)
       ORDER BY m."publishedAt" DESC, m.id DESC
       LIMIT 48`,
      artistKey,
    ) as QueryRow[];
    const visible = await excludeHeldInstagramPosts(rows);
    return selectInstagramPortfolioWorks(
      visible.map((row) => ({
        id: row.id,
        artistId: row.artistId,
        permalink: row.permalink,
        artistName: row.artistName,
        caption: row.caption ?? "",
        publishedAt: new Date(row.publishedAt).toISOString(),
        status: row.status,
        promotionKind: row.promotionKind,
        connectionStatus: row.connectionStatus,
        consented: row.consentedAt != null,
        moderation: row.moderation,
        promotedArtworkId: row.promotedArtworkId,
        held: false,
      })),
      { artistId: visible[0]?.artistId ?? artistKey, nativeArtworkIds },
    );
  } catch {
    return [];
  }
}
