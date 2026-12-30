import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { updateContentItem } from "@/lib/promotion/contentStore";
import { serializeContentItem } from "@/lib/promotion/serialize";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string; contentId: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const updated = await updateContentItem(params.id, params.contentId, body || {});
    return NextResponse.json({ ok: true, content: serializeContentItem(updated) });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("PATCH /api/admin/promotion/enrollments/[id]/contents/[contentId] failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
