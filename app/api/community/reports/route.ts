import { NextRequest, NextResponse } from "next/server";
import { createReport } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const report = await createReport(currentCommunityViewer(), body);
    return NextResponse.json({ report });
  } catch (error) {
    return communityJsonError(error);
  }
}
