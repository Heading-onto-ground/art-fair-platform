import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";
import { adminBoardKey, listAdminCommunityPosts } from "@/lib/community/adminDesk";
import { communityJsonError } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    if (!getAdminSession()) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const posts = await listAdminCommunityPosts(adminBoardKey(url.searchParams.get("board")), url.searchParams.get("topicId"));
    return NextResponse.json({ posts });
  } catch (error) {
    return communityJsonError(error);
  }
}
