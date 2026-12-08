import { NextResponse } from "next/server";
import { recordCommunityPostView } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const viewCount = await recordCommunityPostView(params.id, currentCommunityViewer());
    if (viewCount == null) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ viewCount });
  } catch (error) {
    return communityJsonError(error);
  }
}
