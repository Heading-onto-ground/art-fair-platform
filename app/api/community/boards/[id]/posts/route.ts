import { NextRequest, NextResponse } from "next/server";
import { createBoardPost } from "@/lib/community/boardStore";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    const post = await createBoardPost(currentCommunityViewer(), params.id, body);
    return NextResponse.json({ post: { id: post.id, title: post.title } });
  } catch (error) {
    return communityJsonError(error);
  }
}
