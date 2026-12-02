import { NextRequest, NextResponse } from "next/server";
import { deleteBoard, updateBoard } from "@/lib/community/boardStore";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const board = await updateBoard(currentCommunityViewer(), params.id, body);
    return NextResponse.json({ board });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    await deleteBoard(currentCommunityViewer(), params.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return communityJsonError(error);
  }
}
