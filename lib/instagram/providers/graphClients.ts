import type { IgGraphMedia } from "../types";
import { IG_MEDIA_FIELDS } from "../types";
import { graphFacebookUrl, META_GRAPH_API_VERSION } from "../unified/constants";

export type GraphHttp = {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

/** Classify a failed media read without a separate debug_token request. */
export function graphMediaFailure(status: number, body: unknown): Error {
  const code = typeof body === "object" && body && "error" in body
    ? Number((body as { error?: { code?: number } }).error?.code)
    : Number.NaN;
  if (status === 401 || code === 190 || code === 102 || code === 463) return new Error("token_invalid");
  if (status === 429 || code === 4 || code === 17 || code === 32 || code === 613) return new Error("rate_limited");
  return new Error("graph_media_failed");
}

async function throwGraphMediaFailure(res: Response): Promise<never> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  throw graphMediaFailure(res.status, body);
}

export async function fetchRealInstagramLoginMediaPage(
  accessToken: string,
  igUserId: string,
  after: string | undefined,
  http: GraphHttp = { fetch: (input, init) => fetch(input, init) },
): Promise<{ data: IgGraphMedia[]; next?: string }> {
  const url = new URL(`https://graph.instagram.com/v21.0/${encodeURIComponent(igUserId)}/media`);
  url.searchParams.set("fields", IG_MEDIA_FIELDS);
  url.searchParams.set("limit", "25");
  url.searchParams.set("access_token", accessToken);
  if (after) url.searchParams.set("after", after);
  const res = await http.fetch(url.toString(), { method: "GET" });
  if (!res.ok) await throwGraphMediaFailure(res);
  const json = (await res.json()) as {
    data?: IgGraphMedia[];
    paging?: { cursors?: { after?: string } };
  };
  return { data: json.data ?? [], next: json.paging?.cursors?.after };
}

export async function fetchUnifiedLoginMediaPage(
  accessToken: string,
  igUserId: string,
  after: string | undefined,
  http: GraphHttp = { fetch: (input, init) => fetch(input, init) },
): Promise<{ data: IgGraphMedia[]; next?: string }> {
  const url = new URL(graphFacebookUrl(`/${encodeURIComponent(igUserId)}/media`));
  url.searchParams.set("fields", IG_MEDIA_FIELDS);
  url.searchParams.set("limit", "25");
  url.searchParams.set("access_token", accessToken);
  if (after) url.searchParams.set("after", after);
  const res = await http.fetch(url.toString(), { method: "GET" });
  if (!res.ok) await throwGraphMediaFailure(res);
  const json = (await res.json()) as {
    data?: IgGraphMedia[];
    paging?: { cursors?: { after?: string } };
  };
  return { data: json.data ?? [], next: json.paging?.cursors?.after };
}

export async function debugAccessToken(
  accessToken: string,
  appAccessToken: string,
  http: GraphHttp = { fetch: (input, init) => fetch(input, init) },
): Promise<{ valid: boolean; userId?: string }> {
  const url = new URL(graphFacebookUrl("/debug_token"));
  url.searchParams.set("input_token", accessToken);
  url.searchParams.set("access_token", appAccessToken);
  const res = await http.fetch(url.toString(), { method: "GET" });
  if (!res.ok) return { valid: false };
  const json = (await res.json()) as { data?: { is_valid?: boolean; user_id?: string } };
  return { valid: !!json.data?.is_valid, userId: json.data?.user_id };
}