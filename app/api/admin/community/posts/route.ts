import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";
import { adminBoardId, listAdminCommunityBoards, listAdminCommunityPosts } from "@/lib/community/adminDesk";
import { communityJsonError } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export async function GET(req: NextRequest) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const boardId = adminBoardId(new URL(req.url).searchParams.get("boardId"));
    const [boards, posts] = await Promise.all([
      listAdminCommunityBoards(),
      listAdminCommunityPosts(boardId),
    ]);
    return NextResponse.json({ boards, posts, boardId });
  } catch (error) {
    return communityJsonError(error);
  }
}
