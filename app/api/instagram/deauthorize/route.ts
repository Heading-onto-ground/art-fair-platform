import { NextRequest, NextResponse } from "next/server";
import { getInstagramStore } from "@/lib/instagram/store";
import { handleDeauthorize } from "@/lib/instagram/metaCallbacks";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const signed = form?.get("signed_request");
  if (!signed || typeof signed !== "string") {
    return NextResponse.json({ error: "missing_signed_request" }, { status: 400 });
  }
  const result = await handleDeauthorize(getInstagramStore(), signed);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 403 });
  return NextResponse.json({ ok: true });
}