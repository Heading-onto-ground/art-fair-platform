import { NextResponse } from "next/server";
import { recordTopicView } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: { slug: string } }) {
  try {
    await recordTopicView(params.slug, currentCommunityViewer());
    return NextResponse.json({ ok: true });
  } catch (error) {
    return communityJsonError(error);
  }
}
