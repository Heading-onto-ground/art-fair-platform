import { normalizeHashtag } from "@/lib/hashtags";
import { confirmedPublishInstant } from "@/lib/instagram/time";

/**
 * Recent-post search. Sorted only by the stored Instagram publish time.
 * The home ranker does not call this, and this does not call the home ranker.
 *
 * Catalog: the four posts already approved for the public homepage.
 * The isolated collection has 26 rows. All 26 are still CANDIDATE, none have
 * a stored hashtag, and 25 have a caption. The other 22 stay out of search.
 */
export type SearchablePost = {
  id: string;
  permalink: string;
  artistName: string;
  publishedAt: string;
  caption: string;
  hashtags: string[];
  publicConsent: boolean;
  connectionActive: boolean;
};

const APPROVED_PUBLIC: SearchablePost[] = [
  {
    id: "Dge8dMcB-Vt",
    permalink: "https://www.instagram.com/p/Dge8dMcB-Vt/",
    artistName: "1wh13",
    publishedAt: confirmedPublishInstant("Dge8dMcB-Vt", "2026-12-03T01:44:56.000Z"),
    caption: "",
    hashtags: [],
    publicConsent: true,
    connectionActive: true,
  },
  {
    id: "DcDjpvFpPs4",
    permalink: "https://www.instagram.com/reel/DcDjpvFpPs4/",
    artistName: "1wh13",
    publishedAt: "2026-08-15T00:23:16.000Z",
    caption: "tree, 30f",
    hashtags: [],
    publicConsent: true,
    connectionActive: true,
  },
  {
    id: "DbQbvHnpD-d",
    permalink: "https://www.instagram.com/reel/DbQbvHnpD-d/",
    artistName: "1wh13",
    publishedAt: "2026-07-26T03:52:51.000Z",
    caption: "Minimum Space for Existence",
    hashtags: [],
    publicConsent: true,
    connectionActive: true,
  },
  {
    id: "DXWuPkzCerp",
    permalink: "https://www.instagram.com/reel/DXWuPkzCerp/",
    artistName: "1wh13",
    publishedAt: "2026-04-20T04:24:23.000Z",
    caption: "If you have a friend who fights — UFC, boxing, whatever —\nsend them this.\n\nThis isn’t a portrait.\nThis is the moment before the punch.\n\nBefore the punch.\nBefore the crowd.\n\nGift this as a talisman for victory.\nTag a fighter.\n\n🥊 “Fighting Pose” (after Muhammad Ali)",
    hashtags: [],
    publicConsent: true,
    connectionActive: true,
  },
];

function visible(post: SearchablePost): boolean {
  return post.publicConsent && post.connectionActive;
}

function byNewest(a: SearchablePost, b: SearchablePost): number {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

function matches(post: SearchablePost, query: string): boolean {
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

/** Empty query lists every public post. A leading # searches hashtags only. */
export function searchRecentPosts(query: string, posts: readonly SearchablePost[] = APPROVED_PUBLIC): SearchablePost[] {
  return posts.filter((post) => visible(post) && matches(post, query)).sort(byNewest);
}
