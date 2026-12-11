import { NextRequest, NextResponse } from "next/server";
import { getPost, serializePost } from "@/app/data/community";
import { prisma } from "@/lib/prisma";
import { canReadPost, canReadTopic } from "@/lib/community/policy";
import { deleteOwnPost, updateOwnPost } from "@/lib/community/service";
import { communityJsonError, currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

async function readablePost(id: string) {
  const viewer = currentCommunityViewer();
  const post = await getPost(id);
  if (!post) return { viewer, post: null, topic: null };
  const topic = post.topicId
    ? await prisma.communityTopic.findUnique({ where: { id: post.topicId } })
    : null;
  if (topic && !canReadTopic({
    status: topic.status as "DRAFT",
    visibility: topic.visibility as "PUBLIC",
    submissionOpensAt: topic.submissionOpensAt,
    submissionDeadline: topic.submissionDeadline,
  }, viewer)) {
    return { viewer, post: null, topic };
  }
  if (!canReadPost(post, topic ? {
    status: topic.status as "OPEN",
    visibility: topic.visibility as "PUBLIC",
  } : null, viewer)) {
    return { viewer, post: null, topic };
  }
  const { boardAllows, topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await boardAllows(post.boardId, viewer))) return { viewer, post: null, topic };
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) return { viewer, post: null, topic };
  return { viewer, post, topic };
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { viewer, post, topic } = await readablePost(params.id);
    if (!post) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({
      post: serializePost(post, viewer.userId ?? undefined),
      topic: topic ? { slug: topic.slug, title: topic.title, status: topic.status, room: topic.room } : null,
    });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json().catch(() => ({}));
    const post = await updateOwnPost(params.id, currentCommunityViewer(), body);
    return NextResponse.json({ post });
  } catch (error) {
    return communityJsonError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await deleteOwnPost(params.id, currentCommunityViewer());
    return NextResponse.json({ ok: true });
  } catch (error) {
    return communityJsonError(error);
  }
}
