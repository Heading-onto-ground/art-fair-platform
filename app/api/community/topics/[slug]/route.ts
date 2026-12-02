import { NextResponse } from "next/server";
import { getTopicDetail } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  try {
    const detail = await getTopicDetail(params.slug, currentCommunityViewer());
    if (!detail) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(detail);
  } catch (error) {
    return communityJsonError(error);
  }
}
