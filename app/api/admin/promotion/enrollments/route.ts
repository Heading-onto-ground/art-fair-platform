import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { createEnrollment, listEnrollments, PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function serializeEnrollment(row: Awaited<ReturnType<typeof listEnrollments>>[number]) {
  return {
    id: row.id,
    status: row.status,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    consentAt: row.consentAt?.toISOString() ?? null,
    notes: row.notes,
    provenance: row.provenance,
    artistEntityId: row.artistEntityId,
    selectedWorkCount: row._count.selectedWorks,
    artist: row.artistProfile,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const rows = await listEnrollments();
    return NextResponse.json({ ok: true, enrollments: rows.map(serializeEnrollment) });
  } catch (e) {
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const created = await createEnrollment({
      artistProfileId: body?.artistProfileId,
      artistId: body?.artistId,
      status: body?.status,
      startsAt: body?.startsAt,
      endsAt: body?.endsAt,
      consentAt: body?.consentAt,
      notes: body?.notes,
    });
    return NextResponse.json({ ok: true, enrollment: serializeEnrollment(created) }, { status: 201 });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("POST /api/admin/promotion/enrollments failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
