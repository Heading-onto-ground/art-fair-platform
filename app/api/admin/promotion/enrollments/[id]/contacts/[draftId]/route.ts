import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { updateContactDraft } from "@/lib/promotion/contactStore";
import { serializeContactDraft } from "@/lib/promotion/serialize";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string; draftId: string } }) {
  const { admin, error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const updated = await updateContactDraft(params.id, params.draftId, body || {}, admin.email);
    return NextResponse.json({ ok: true, draft: serializeContactDraft(updated) });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("PATCH /api/admin/promotion/enrollments/[id]/contacts/[draftId] failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
