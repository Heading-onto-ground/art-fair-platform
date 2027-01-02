import { normalizeHashtag } from "@/lib/hashtags";

/**
 * Discover is ordered by original publish time only.
 * DiscoverItem intentionally has no likes, followers or paid-placement fields,
 * so a ranking signal cannot leak into the sort by accident.
 */
export type DiscoverItem = {
  id: string;
  source: "ROB" | "INSTAGRAM";
  publishedAt: Date;
  caption: string | null;
  hashtags: string[];
  medium: string | null;
  artistName: string;
  artistCity: string | null;
  artistCountry: string | null;
};

export type DiscoverFilter = {
  tag?: string;
  keyword?: string;
  artistName?: string;
  medium?: string;
  location?: string;
};

export const DISCOVER_PAGE_SIZE = 24;
export const DISCOVER_MAX_PAGE_SIZE = 60;

export function compareNewestFirst(a: DiscoverItem, b: DiscoverItem): number {
  const dt = b.publishedAt.getTime() - a.publishedAt.getTime();
  if (dt !== 0) return dt;
  // Stable tiebreak so pagination never repeats or skips rows.
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

function contains(haystack: string | null | undefined, needle: string): boolean {
  return (haystack ?? "").toLowerCase().includes(needle.toLowerCase());
}

export function matchesFilter(item: DiscoverItem, f: DiscoverFilter): boolean {
  if (f.tag) {
    const tag = normalizeHashtag(f.tag);
    if (tag && !item.hashtags.includes(tag)) return false;
  }
  if (f.keyword?.trim() && !contains(item.caption, f.keyword.trim())) return false;
  if (f.artistName?.trim() && !contains(item.artistName, f.artistName.trim())) return false;
  if (f.medium?.trim() && !contains(item.medium, f.medium.trim())) return false;
  if (f.location?.trim()) {
    const q = f.location.trim();
    if (!contains(item.artistCity, q) && !contains(item.artistCountry, q)) return false;
  }
  return true;
}

export function encodeCursor(item: Pick<DiscoverItem, "publishedAt" | "id">): string {
  return Buffer.from(`${item.publishedAt.toISOString()}|${item.id}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string | undefined | null): { publishedAt: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const [iso, ...rest] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    const id = rest.join("|");
    const publishedAt = new Date(iso);
    if (!id || Number.isNaN(publishedAt.getTime())) return null;
    return { publishedAt, id };
  } catch {
    return null;
  }
}

/**
 * Prisma keyset predicate for the same ordering (publishedAt DESC, id DESC).
 * Pair with @@index([publishedAt(sort: Desc), id(sort: Desc)]).
 */
export function keysetWhere(cursor: { publishedAt: Date; id: string } | null) {
  if (!cursor) return {};
  return {
    OR: [
      { publishedAt: { lt: cursor.publishedAt } },
      { publishedAt: cursor.publishedAt, id: { lt: cursor.id } },
    ],
  };
}

export function queryDiscover(
  items: DiscoverItem[],
  filter: DiscoverFilter,
  opts: { cursor?: string | null; limit?: number } = {},
): { items: DiscoverItem[]; nextCursor: string | null } {
  const limit = Math.min(DISCOVER_MAX_PAGE_SIZE, Math.max(1, opts.limit ?? DISCOVER_PAGE_SIZE));
  const cursor = decodeCursor(opts.cursor);
  const sorted = items.filter((i) => matchesFilter(i, filter)).sort(compareNewestFirst);
  const start = cursor
    ? sorted.findIndex((i) => compareNewestFirst(i, { ...i, ...cursor }) > 0)
    : 0;
  const rest = start === -1 ? [] : sorted.slice(start);
  const page = rest.slice(0, limit);
  const hasMore = rest.length > limit;
  return { items: page, nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null };
}
