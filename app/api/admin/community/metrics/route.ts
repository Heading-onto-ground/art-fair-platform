import { NextResponse } from "next/server";
import { pilotMetrics } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json({ metrics: await pilotMetrics() });
  } catch (error) {
    return communityJsonError(error);
  }
}
