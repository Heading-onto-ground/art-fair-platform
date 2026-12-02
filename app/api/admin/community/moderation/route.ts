import { NextRequest, NextResponse } from "next/server";
import { moderateCommunity } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const result = await moderateCommunity(currentCommunityViewer(), body);
    return NextResponse.json(result);
  } catch (error) {
    return communityJsonError(error);
  }
}
