import { NextRequest, NextResponse } from "next/server";
import { makeCurrentTopic, removeTopic, updateTopic } from "@/lib/community/service";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const viewer = currentCommunityViewer();
    if (body.makeCurrent === true && body.title == null) {
      const topic = await makeCurrentTopic(params.id, viewer);
      return NextResponse.json({ topic });
    }
    const topic = await updateTopic(params.id, viewer, body);
    return NextResponse.json({ topic });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.json(await removeTopic(params.id, currentCommunityViewer()));
  } catch (error) {
    return communityJsonError(error);
  }
}
