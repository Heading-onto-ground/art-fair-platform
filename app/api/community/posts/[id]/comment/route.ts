import { NextRequest, NextResponse } from "next/server";
import { getPost, serializePost } from "@/app/data/community";
import { commentOnPost, deleteOwnComment, updateOwnComment } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const viewer = currentCommunityViewer();
    const body = await req.json().catch(() => ({}));
    const comment = await commentOnPost(params.id, viewer, body);
    const updatedPost = await getPost(params.id);
    return NextResponse.json({
      comment,
      post: updatedPost ? serializePost(updatedPost, viewer.userId ?? undefined) : null,
    });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const viewer = currentCommunityViewer();
    const body = await req.json().catch(() => ({}));
    await updateOwnComment(params.id, String(body.commentId || ""), viewer, body.content);
    const updatedPost = await getPost(params.id);
    return NextResponse.json({ ok: true, post: updatedPost ? serializePost(updatedPost, viewer.userId ?? undefined) : null });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const viewer = currentCommunityViewer();
    const body = await req.json().catch(() => ({}));
    await deleteOwnComment(params.id, String(body.commentId || ""), viewer);
    const updatedPost = await getPost(params.id);
    return NextResponse.json({ ok: true, post: updatedPost ? serializePost(updatedPost, viewer.userId ?? undefined) : null });
  } catch (error) {
    return communityJsonError(error);
  }
}
