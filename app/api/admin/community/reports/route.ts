import { NextRequest, NextResponse } from "next/server";
import { listReports, reviewReport } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json({ reports: await listReports() });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const report = await reviewReport(String(body.id || ""), currentCommunityViewer(), body);
    return NextResponse.json({ report });
  } catch (error) {
    return communityJsonError(error);
  }
}
