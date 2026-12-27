import type { IgGraphMedia, IgMediaPage } from "./types";

/**
 * Fake Graph API for tests and the local prototype.
 * All posts are invented; nothing here reads or reproduces a real artist's work.
 */
export type MockGraph = {
  fetchPage(opts?: { after?: string; limit?: number }): Promise<IgMediaPage>;
  /** Simulates the artist deleting a post on Instagram. */
  removePost(id: string): void;
  addPost(post: IgGraphMedia): void;
  failAfterPages?: number;
};

export function makeMockPost(i: number, overrides: Partial<IgGraphMedia> = {}): IgGraphMedia {
  // i = 0 is newest. One post per day back from a fixed anchor, so tests are deterministic.
  const anchor = Date.UTC(2026, 10, 30, 12, 0, 0);
  const ts = new Date(anchor - i * 24 * 60 * 60 * 1000).toISOString().replace(".000Z", "+0000");
  return {
    id: `mock_${String(i).padStart(4, "0")}`,
    caption: `Mock study ${i} #drawing #mockwork${i % 3}`,
    media_type: "IMAGE",
    media_product_type: "FEED",
    permalink: `https://www.instagram.com/p/MOCK${i}/`,
    timestamp: ts,
    media_url: `https://mock.invalid/cdn/${i}.jpg?sig=t${i}`,
    ...overrides,
  };
}

export function createMockGraph(posts: IgGraphMedia[], pageSize = 5): MockGraph {
  let store = [...posts];
  let pagesServed = 0;
  const graph: MockGraph = {
    async fetchPage(opts = {}) {
      if (graph.failAfterPages !== undefined && pagesServed >= graph.failAfterPages) {
        throw new Error("mock graph: simulated network failure");
      }
      pagesServed += 1;
      const size = opts.limit ?? pageSize;
      const start = opts.after ? Number(opts.after) : 0;
      const data = store.slice(start, start + size);
      const next = start + size < store.length ? String(start + size) : undefined;
      return { data, paging: next ? { next: `mock://page/${next}`, cursors: { after: next } } : undefined };
    },
    removePost(id) {
      store = store.filter((p) => p.id !== id);
    },
    addPost(post) {
      store = [post, ...store];
    },
  };
  return graph;
}

export const MAX_SYNC_PAGES = 40;

/** Walks pagination. fetchComplete is true only if the last page had no next cursor. */
export async function fetchAllMedia(
  graph: Pick<MockGraph, "fetchPage">,
  maxPages = MAX_SYNC_PAGES,
): Promise<{ media: IgGraphMedia[]; fetchComplete: boolean }> {
  const media: IgGraphMedia[] = [];
  let after: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    let res: IgMediaPage;
    try {
      res = await graph.fetchPage({ after });
    } catch {
      return { media, fetchComplete: false };
    }
    media.push(...res.data);
    after = res.paging?.cursors?.after;
    if (!res.paging?.next || !after) return { media, fetchComplete: true };
  }
  return { media, fetchComplete: false };
}
