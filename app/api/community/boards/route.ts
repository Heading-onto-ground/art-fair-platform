import { NextResponse } from "next/server";
import { listBoardTree } from "@/lib/community/boardStore";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const boards = await listBoardTree(currentCommunityViewer());
    return NextResponse.json({ boards });
  } catch (error) {
    return communityJsonError(error);
  }
}
