import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminAuth";
import { addComment, getPost, serializePost } from "@/app/data/community";
import { IdempotencyConflictError } from "@/lib/community/idempotency";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ADMIN_AUTHOR_ID = "admin";
const ADMIN_AUTHOR_NAME = "관리자";

/** POST — admin posts a comment as "관리자" */
export async function POST(req: NextRequest) {
  const admin = getAdminSession();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { postId, content, idempotencyKey } = await req.json().catch(() => ({}));
  if (!postId || !content?.trim()) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const post = await prisma.communityPost.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) return NextResponse.json({ error: "post not found" }, { status: 404 });

  let comment;
  try {
    comment = await addComment({
      postId,
      authorId: ADMIN_AUTHOR_ID,
      authorName: ADMIN_AUTHOR_NAME,
      authorRole: "gallery",
      content: content.trim(),
      idempotencyKey,
    });
  } catch (error) {
    if (error instanceof IdempotencyConflictError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    throw error;
  }

  return NextResponse.json({
    ok: true,
    comment: {
      id: comment.id,
      authorId: comment.authorId,
      authorName: comment.authorName,
      content: comment.content,
      createdAt: comment.createdAt.toISOString(),
    },
  });
}

/** DELETE — admin deletes any comment */
export async function DELETE(req: NextRequest) {
  const admin = getAdminSession();
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { commentId } = await req.json().catch(() => ({}));
  if (!commentId) return NextResponse.json({ error: "commentId required" }, { status: 400 });

  const comment = await prisma.communityComment.findUnique({ where: { id: commentId }, select: { id: true, postId: true } });
  if (!comment) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.communityComment.delete({ where: { id: commentId } });
  const updatedPost = await getPost(comment.postId);
  return NextResponse.json({ ok: true, post: updatedPost ? serializePost(updatedPost, ADMIN_AUTHOR_ID) : null });
}
