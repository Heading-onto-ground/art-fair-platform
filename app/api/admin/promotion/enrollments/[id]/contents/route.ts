import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { createContentItem, listContentItems } from "@/lib/promotion/contentStore";
import { serializeContentItem } from "@/lib/promotion/serialize";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const rows = await listContentItems(params.id);
    return NextResponse.json({ ok: true, contents: rows.map(serializeContentItem) });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("GET /api/admin/promotion/enrollments/[id]/contents failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const created = await createContentItem(params.id, body || {});
    return NextResponse.json({ ok: true, content: serializeContentItem(created) }, { status: 201 });
  } catch (e) {
    if (e instanceof PromotionError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    if (isMissingPromotionSchema(e)) {
      return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
    }
    console.error("POST /api/admin/promotion/enrollments/[id]/contents failed:", e);
    return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
