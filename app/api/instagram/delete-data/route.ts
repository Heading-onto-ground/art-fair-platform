import { NextResponse } from "next/server";
import { requireArtistProfile } from "@/lib/instagram/httpAuth";
import { getInstagramStore } from "@/lib/instagram/store";
import { deleteInstagramSubject } from "@/lib/instagram/metaCallbacks";

export const dynamic = "force-dynamic";

/** Delete only the signed-in artist's Instagram data. The ROB account remains. */
export async function POST(req: Request) {
  const auth = await requireArtistProfile({ allowBeforeLaunch: true });
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || body.confirm !== "DELETE_INSTAGRAM_DATA") {
    return NextResponse.json({ ok: false, error: "confirmation_required" }, { status: 400 });
  }
  try {
    const store = getInstagramStore();
    const conn = await store.getConnectionByArtist(auth.artist.id);
    if (!conn) return NextResponse.json({ ok: false, error: "not_connected" }, { status: 404 });
    const result = await deleteInstagramSubject(store, conn.igUserId);
    const row = await store.getDeletionByCode(result.confirmation_code);
    const completed = row?.status === "COMPLETED";
    return NextResponse.json(
      {
        ok: completed,
        status: row?.status ?? "RECEIVED",
        confirmation_code: result.confirmation_code,
        url: `/data-deletion/status?code=${encodeURIComponent(result.confirmation_code)}`,
      },
      { status: completed ? 200 : 202 },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "deletion_failed" }, { status: 503 });
  }
}
