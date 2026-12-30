import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { listSelectableArtworks, PromotionError, selectArtwork, unselectArtwork } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const artworks = await listSelectableArtworks(params.id);
    return NextResponse.json({ ok: true, artworks });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments/[id]/works failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const selected = await selectArtwork(params.id, body?.artworkId, body?.note);
    return NextResponse.json({
      ok: true,
      selectedWork: {
        id: selected.id,
        artworkId: selected.artworkId,
        sortOrder: selected.sortOrder,
        note: selected.note,
        provenance: selected.provenance,
      },
    });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("POST /api/admin/promotion/enrollments/[id]/works failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const artworkId = body?.artworkId || url.searchParams.get("artworkId");
    await unselectArtwork(params.id, artworkId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("DELETE /api/admin/promotion/enrollments/[id]/works failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
