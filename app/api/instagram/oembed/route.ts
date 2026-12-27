import { NextRequest, NextResponse } from "next/server";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { fetchOfficialEmbed, parseArtistPermalink } from "@/lib/instagram/oembed";
import { getInstagramStore } from "@/lib/instagram/store";
import { getDeletionLedger } from "@/lib/instagram/deletionLedger";
import { createRuntimeBudget } from "@/lib/instagram/runtimeBudget";

export const dynamic = "force-dynamic";

function canonical(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(url.hostname)) return null;
    return url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Logged-in artist preview of an official embed. Nothing from the response is stored. */
export async function GET(req: NextRequest) {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;
  const permalink = parseArtistPermalink(req.nextUrl.searchParams.get("url") || "");
  if (!permalink) return NextResponse.json({ error: "invalid_permalink" }, { status: 400 });

  const store = getInstagramStore();
  const conn = await store.getConnectionByArtist(auth.artist.id);
  if (!conn || conn.status !== "ACTIVE" || await getDeletionLedger().isHeld(conn.igUserId)) {
    return NextResponse.json({ error: "not_connected" }, { status: 404 });
  }
  const media = await store.listMedia(conn.id);
  const owned = media.some(
    (row) =>
      row.artistProfileId === auth.artist.id &&
      row.status !== "SOURCE_REMOVED" &&
      row.status !== "DISCONNECTED" &&
      canonical(row.permalink) === canonical(permalink.url),
  );
  if (!owned) return NextResponse.json({ error: "media_not_found" }, { status: 404 });

  try {
    const budget = await createRuntimeBudget(store, conn.id, "oembed");
    if (budget) await budget.consume();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "api_budget_exceeded" || message === "daily_cap_unset") {
      return NextResponse.json({ error: message }, { status: 429 });
    }
    return NextResponse.json({ error: "usage_ledger_unavailable" }, { status: 503 });
  }

  const embed = await fetchOfficialEmbed(permalink.url);
  if (!embed.ok) return NextResponse.json({ error: embed.reason }, { status: embed.status || 502 });
  return NextResponse.json(
    {
      permalink: permalink.url,
      kind: permalink.kind,
      html: embed.html,
      width: embed.width,
      type: embed.type,
      providerName: embed.providerName,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
