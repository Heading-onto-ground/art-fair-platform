import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { createContactDraft, listContactDesk, recordContactEvent } from "@/lib/promotion/contactStore";
import { serializeContactDraft, serializeContactEvent } from "@/lib/promotion/serialize";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const desk = await listContactDesk(params.id);
    return NextResponse.json({
      ok: true,
      enrollmentBlock: desk.enrollmentBlock,
      drafts: desk.drafts.map(serializeContactDraft),
      events: desk.events.map(serializeContactEvent),
      galleries: desk.galleries,
      priorByGallery: Object.fromEntries(
        Object.entries(desk.priorByGallery).map(([galleryId, events]) => [galleryId, events.map(serializeContactEvent)]),
      ),
      followUps: desk.followUps.map(serializeContactEvent),
    });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments/[id]/contacts failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { admin, error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    if (body?.kind === "event") {
      const created = await recordContactEvent(params.id, body || {}, admin.email);
      return NextResponse.json({ ok: true, event: serializeContactEvent(created) }, { status: 201 });
    }
    const created = await createContactDraft(params.id, body || {});
    return NextResponse.json({ ok: true, draft: serializeContactDraft(created) }, { status: 201 });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("POST /api/admin/promotion/enrollments/[id]/contacts failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
