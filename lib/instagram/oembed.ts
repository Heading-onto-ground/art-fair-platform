export type ArtistPermalink = {
  url: string;
  kind: "post" | "reel";
};

const HOSTS = new Set(["instagram.com", "www.instagram.com"]);

/** Accept only a public post or reel permalink. Profiles, stories, and other hosts are refused. */
export function parseArtistPermalink(input: string): ArtistPermalink | null {
  let parsed: URL;
  try {
    parsed = new URL(String(input || "").trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (!HOSTS.has(parsed.hostname.toLowerCase())) return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const kind = parts[0];
  if (kind !== "p" && kind !== "reel") return null;
  const code = parts[1];
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  return { url: `https://www.instagram.com/${kind}/${code}/`, kind: kind === "p" ? "post" : "reel" };
}

export type OfficialEmbed =
  | { ok: true; html: string; width: number | null; type: string | null; providerName: string | null }
  | { ok: false; status: number; reason: string };

/**
 * Tokenless Instagram oEmbed. The response is for immediate display only.
 * Callers must not store the HTML, caption, or other metadata.
 */
export async function fetchOfficialEmbed(
  permalink: string,
  fetchImpl: typeof fetch = fetch,
): Promise<OfficialEmbed> {
  const target = new URL("https://graph.facebook.com/v27.0/instagram_oembed");
  target.searchParams.set("url", permalink);
  target.searchParams.set("omitscript", "true");
  target.searchParams.set("maxwidth", "540");
  let response: Response;
  try {
    response = await fetchImpl(target.toString(), { cache: "no-store" });
  } catch {
    return { ok: false, status: 0, reason: "network" };
  }
  if (!response.ok) return { ok: false, status: response.status, reason: "oembed_rejected" };
  const data = (await response.json().catch(() => null)) as { html?: unknown; width?: unknown; type?: unknown; provider_name?: unknown } | null;
  const html = String(data?.html || "");
  if (!html.includes("instagram-media") || !html.includes("data-instgrm-permalink")) {
    return { ok: false, status: response.status, reason: "missing_embed_markup" };
  }
  return {
    ok: true,
    html,
    width: typeof data?.width === "number" ? data.width : null,
    type: typeof data?.type === "string" ? data.type : null,
    providerName: typeof data?.provider_name === "string" ? data.provider_name : null,
  };
}
