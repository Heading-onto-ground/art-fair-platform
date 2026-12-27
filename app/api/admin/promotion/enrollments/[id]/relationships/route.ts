import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/apiGuards";
import { listRelationships, writeRelationship } from "@/lib/promotion/relationshipStore";
import { PromotionError } from "@/lib/promotion/store";
import { isMissingPromotionSchema } from "@/lib/promotion/schemaError";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(e: unknown, label: string) {
  if (e instanceof PromotionError) {
    return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
  }
  if (isMissingPromotionSchema(e)) {
    return NextResponse.json({ ok: false, error: "schema_missing" }, { status: 503 });
  }
  console.error(`${label} /api/admin/promotion/enrollments/[id]/relationships failed:`, e);
  return NextResponse.json({ ok: false, error: "server error" }, { status: 500 });
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { error } = requireAdminSession();
  if (error) return error;
  try {
    const relationships = await listRelationships(params.id);
    return NextResponse.json({ ok: true, ...relationships });
  } catch (e) {
    return failure(e, "GET");
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { admin, error } = requireAdminSession();
  if (error) return error;
  try {
    const body = await req.json().catch(() => null);
    const result = await writeRelationship(params.id, body, admin.email);
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (e) {
    return failure(e, "POST");
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { admin, error } = requireAdminSession();
  if (error) return error;
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
    }
    const { recordType, recordId, ...fields } = body as Record<string, unknown>;
    if (typeof recordType !== "string" || typeof recordId !== "string" || !recordId) {
      return NextResponse.json({ ok: false, error: "record_required" }, { status: 400 });
    }
    const result = await writeRelationship(params.id, fields, admin.email, { type: recordType, id: recordId });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return failure(e, "PATCH");
  }
}
