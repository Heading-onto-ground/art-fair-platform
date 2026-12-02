import { NextRequest, NextResponse } from "next/server";
import { createTopicPost } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    const post = await createTopicPost(params.slug, currentCommunityViewer(), body);
    return NextResponse.json({ post });
  } catch (error) {
    return communityJsonError(error);
  }
}
