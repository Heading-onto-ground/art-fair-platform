import { fetchAllMedia, createMockGraph, makeMockPost } from "./mockGraph";
import type { IgGraphMedia } from "./types";
import type { InstagramRuntimeConfig } from "./config";
import { decryptToken } from "./security";
import { getInstagramAuthProvider, resolveLoginProviderKind } from "./providers";
import { MAX_SYNC_PAGES } from "./mockGraph";
import { BudgetLedgerError, currentRuntimeBudget } from "./runtimeBudget";

export type GraphHttp = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

type Env = Record<string, string | undefined>;

/** The isolated test host stops after one page. Production keeps the existing page cap. */
export function syncFetchBudget(env: Env = process.env): { maxPages: number; maxMedia: number } {
  if (env.INSTAGRAM_TEST_HOST === "1") return { maxPages: 1, maxMedia: 25 };
  return { maxPages: MAX_SYNC_PAGES, maxMedia: Number.POSITIVE_INFINITY };
}

export async function fetchArtistMedia(
  config: InstagramRuntimeConfig,
  opts: {
    igUserId: string;
    tokenCipher: string | null;
    username?: string;
    budget?: { maxPages: number; maxMedia: number };
    /** Increments before each real Graph request and throws api_budget_exceeded at the cap. */
    meter?: { allow(calls?: number): void };
  },
): Promise<{ media: IgGraphMedia[]; fetchComplete: boolean; stop: "end" | "cap" | "error" }> {
  const provider = getInstagramAuthProvider();
  if (!provider) throw new Error("instagram_provider_missing");

  const runtimeBudget = currentRuntimeBudget();
  if (config.mockOAuth) {
    if (runtimeBudget) await runtimeBudget.consume();
    const posts = Array.from({ length: 12 }, (_, i) =>
      makeMockPost(i, {
        caption: `Mock @${opts.username ?? "artist"} #drawing #robtest`,
      }),
    );
    const graph = createMockGraph(posts, 5);
    const mocked = await fetchAllMedia(graph);
    return { ...mocked, stop: mocked.fetchComplete ? "end" : "cap" };
  }

  if (!opts.tokenCipher) throw new Error("token_missing");
  const token = decryptToken(opts.tokenCipher, config.tokenEncKey);
  const budget = opts.budget ?? syncFetchBudget();
  const media: IgGraphMedia[] = [];
  let after: string | undefined;
  for (let page = 0; page < budget.maxPages; page += 1) {
    let res: { data: IgGraphMedia[]; next?: string };
    try {
      if (!runtimeBudget) opts.meter?.allow(1);
      res = await provider.fetchMediaPage(token, opts.igUserId, after);
    } catch (error) {
      if (error instanceof Error && (error.message === "api_budget_exceeded" || error.message === "token_invalid" || error.message === "rate_limited" || error.message === "usage_ledger_required")) {
        throw error;
      }
      // A ledger failure must not be treated as a partial media response.
      if (runtimeBudget && error instanceof BudgetLedgerError) throw error;
      return { media: media.slice(0, budget.maxMedia), fetchComplete: false, stop: "error" };
    }
    media.push(...res.data);
    if (!res.next) return { media: media.slice(0, budget.maxMedia), fetchComplete: media.length <= budget.maxMedia, stop: "end" };
    if (media.length >= budget.maxMedia) return { media: media.slice(0, budget.maxMedia), fetchComplete: false, stop: "cap" };
    after = res.next;
  }
  return { media: media.slice(0, budget.maxMedia), fetchComplete: false, stop: "cap" };
}

export function activeGraphHost(): string {
  return resolveLoginProviderKind() === "unified_login" ? "graph.facebook.com" : "graph.instagram.com";
}