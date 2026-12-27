import { NextResponse } from "next/server";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { getInstagramStore } from "@/lib/instagram/store";
import { publicMediaItem } from "@/lib/instagram/apiDto";
import { setMediaSelection } from "@/lib/instagram/connectionService";
import { getDeletionLedger } from "@/lib/instagram/deletionLedger";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;
  const store = getInstagramStore();
  const conn = await store.getConnectionByArtist(auth.artist.id);
  if (!conn || conn.status !== "ACTIVE" || await getDeletionLedger().isHeld(conn.igUserId)) {
    return NextResponse.json({ items: [], connected: false }, { headers: { "Cache-Control": "no-store" } });
  }
  const media = await store.listMedia(conn.id);
  return NextResponse.json(
    {
      connected: true,
      items: media
        .filter(
          (row) =>
            row.artistProfileId === auth.artist.id &&
            row.connectionId === conn.id &&
            row.status !== "SOURCE_REMOVED" &&
            row.status !== "DISCONNECTED",
        )
        .map((row) => publicMediaItem(conn, row)),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** POST body: { selections: { externalMediaId, publish, portfolioReference? }[] } */
export async function POST(req: Request) {
  const auth = await requireArtistProfile();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.selections) || body.selections.length > 500) {
    return NextResponse.json({ ok: false, error: "invalid_selection" }, { status: 400 });
  }
  const selections = body.selections as unknown[];
  if (
    selections.some((s) => {
      if (!s || typeof s !== "object") return true;
      const item = s as Record<string, unknown>;
      return (
        typeof item.externalMediaId !== "string" ||
        !item.externalMediaId ||
        typeof item.publish !== "boolean" ||
        (item.portfolioReference !== undefined && typeof item.portfolioReference !== "boolean")
      );
    })
  ) {
    return NextResponse.json({ ok: false, error: "invalid_selection" }, { status: 400 });
  }
  try {
    await setMediaSelection(
      getInstagramStore(),
      auth.artist.id,
      (selections as Array<{ externalMediaId: string; publish: boolean; portfolioReference?: boolean }>).map((s) => ({
        externalMediaId: s.externalMediaId,
        publish: s.publish,
        portfolioReference: s.portfolioReference === true,
      })),
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    const raw = e instanceof Error ? e.message : "";
    const msg = /^[a-z][a-z0-9_]{0,63}$/.test(raw) ? raw : "selection_failed";
    return NextResponse.json({ ok: false, error: msg }, { status: msg === "media_not_found" ? 404 : 400 });
  }
}
