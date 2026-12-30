import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { getEnrollment, PromotionError, updateEnrollment } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function serializeDetail(row: NonNullable<Awaited<ReturnType<typeof getEnrollment>>>) {
  return {
    id: row.id,
    status: row.status,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    consentAt: row.consentAt?.toISOString() ?? null,
    notes: row.notes,
    provenance: row.provenance,
    artistEntityId: row.artistEntityId,
    artist: row.artistProfile,
    selectedWorks: row.selectedWorks.map((item) => ({
      id: item.id,
      artworkId: item.artworkId,
      sortOrder: item.sortOrder,
      note: item.note,
      provenance: item.provenance,
      artwork: item.artwork,
      usableForPromotion: Boolean(item.artwork?.isPublic),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const row = await getEnrollment(params.id);
    if (!row) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, enrollment: serializeDetail(row) });
  } catch (e) {
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments/[id] failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    await updateEnrollment(params.id, {
      status: body?.status,
      startsAt: body?.startsAt,
      endsAt: body?.endsAt,
      consentAt: body?.consentAt,
      notes: body?.notes,
    });
    const row = await getEnrollment(params.id);
    if (!row) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, enrollment: serializeDetail(row) });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("PATCH /api/admin/promotion/enrollments/[id] failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
