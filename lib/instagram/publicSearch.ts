import { normalizeHashtag } from "@/lib/hashtags";
import { decodeCursor, encodeCursor } from "@/lib/instagram/discoverQuery";

/**
 * Search over posts the caller already loaded from the artist's own connection.
 * There is no built-in catalog. A disconnected account or a withdrawn post never matches.
 */
export type PublicSearchPost = {
  id: string;
  permalink: string;
  artistName: string;
  publishedAt: string;
  caption: string;
  hashtags: string[];
  publicConsent: boolean;
  connectionActive: boolean;
};

export const PUBLIC_SEARCH_PAGE_SIZE = 24;

function visible(post: PublicSearchPost): boolean {
  return post.publicConsent && post.connectionActive;
}

function byNewest(a: PublicSearchPost, b: PublicSearchPost): number {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

function matches(post: PublicSearchPost, query: string): boolean {
  const raw = query.trim();
  if (!raw) return true;
  if (raw.startsWith("#")) {
    const tag = normalizeHashtag(raw);
    return tag.length >= 2 && post.hashtags.includes(tag);
  }
  const needle = raw.toLowerCase();
  if (post.artistName.toLowerCase().includes(needle)) return true;
  if (post.caption.toLowerCase().includes(needle)) return true;
  return post.hashtags.some((tag) => tag.includes(needle));
}

export function searchPublicInstagramPosts(
  query: string,
  posts: readonly PublicSearchPost[],
  opts: { cursor?: string | null; limit?: number } = {},
): { items: PublicSearchPost[]; nextCursor: string | null } {
  const limit = Math.min(60, Math.max(1, opts.limit ?? PUBLIC_SEARCH_PAGE_SIZE));
  const sorted = posts.filter((post) => visible(post) && matches(post, query)).sort(byNewest);
  const cursor = decodeCursor(opts.cursor);
  const start = cursor
    ? sorted.findIndex((post) => post.publishedAt < cursor.publishedAt.toISOString() || (post.publishedAt === cursor.publishedAt.toISOString() && post.id < cursor.id))
    : 0;
  const page = (start < 0 ? [] : sorted.slice(start)).slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = page.length === limit && last
    ? encodeCursor({ publishedAt: new Date(last.publishedAt), id: last.id })
    : null;
  return { items: page, nextCursor };
}
