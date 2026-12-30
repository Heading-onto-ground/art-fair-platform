import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { summarizePromotionActivity } from "@/lib/promotion/contentStore";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const summary = await summarizePromotionActivity(params.id);
    return NextResponse.json({ ok: true, summary });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments/[id]/summary failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
