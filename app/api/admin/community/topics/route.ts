import { NextRequest, NextResponse } from "next/server";
import { createTopic, listTopicsForAdmin } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json({ topics: await listTopicsForAdmin() });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = getAdminSession();
    if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const topic = await createTopic(currentCommunityViewer(), body, admin.email);
    return NextResponse.json({ topic });
  } catch (error) {
    return communityJsonError(error);
  }
}
