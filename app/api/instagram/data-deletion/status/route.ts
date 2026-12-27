import { NextRequest, NextResponse } from "next/server";
import { getInstagramStore } from "@/lib/instagram/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code");
  if (!code) return NextResponse.json({ error: "missing_code" }, { status: 400 });
  const row = await getInstagramStore().getDeletionByCode(code);
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({
    confirmation_code: row.confirmationCode,
    status: row.status,
    received_at: row.createdAt.toISOString(),
    completed_at: row.completedAt?.toISOString() ?? null,
    message:
      row.status === "COMPLETED"
        ? "Instagram data received from Meta for this request was deleted. The ROB account was not deleted. The completed record keeps the confirmation code, status, and times."
        : "Deletion request received. It is not complete.",
  });
}