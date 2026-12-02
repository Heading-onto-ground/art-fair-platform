import { NextRequest, NextResponse } from "next/server";
import { createBoard, listBoardTree } from "@/lib/community/boardStore";
import { getAdminSession } from "@/lib/adminAuth";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const boards = await listBoardTree(currentCommunityViewer());
    return NextResponse.json({ boards });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const board = await createBoard(currentCommunityViewer(), body);
    return NextResponse.json({ board });
  } catch (error) {
    return communityJsonError(error);
  }
}
