import { NextRequest, NextResponse } from "next/server";
import { updateTopic } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const topic = await updateTopic(params.id, currentCommunityViewer(), body);
    return NextResponse.json({ topic });
  } catch (error) {
    return communityJsonError(error);
  }
}
