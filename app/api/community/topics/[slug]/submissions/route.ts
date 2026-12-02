import { NextRequest, NextResponse } from "next/server";
import { submitTopicArtwork, withdrawSubmission } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    const submission = await submitTopicArtwork(params.slug, currentCommunityViewer(), body);
    return NextResponse.json({ submission });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { slug: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    await withdrawSubmission(params.slug, String(body.submissionId || ""), currentCommunityViewer());
    return NextResponse.json({ ok: true });
  } catch (error) {
    return communityJsonError(error);
  }
}
