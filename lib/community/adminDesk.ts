import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureLegacyBoards } from "@/lib/community/boardStore";
import { GENERAL_ROOM_NAME, READING_ROOM_NAME, TOPIC_ROOM_NAME } from "@/lib/community/rooms";

export type AdminBoardKey = "all" | "topic" | "reading" | "general";

export function adminBoardKey(value: unknown): AdminBoardKey {
  if (value === "topic" || value === "reading" || value === "general") return value;
  return "all";
}

export async function listAdminCommunityPosts(board: AdminBoardKey, topicId?: string | null) {
  await ensureLegacyBoards();
  const topics = await prisma.communityTopic.findMany({ select: { id: true, room: true } }) as { id: string; room: string }[];
  const readingIds = topics.filter((topic) => topic.room === "reading").map((topic) => topic.id);
  const topicIds = topics.filter((topic) => topic.room !== "reading").map((topic) => topic.id);
  const general = await prisma.communityBoard.findFirst({
    where: { name: GENERAL_ROOM_NAME, topicId: null },
    select: { id: true },
  });
  const selected = topicId && topics.some((topic) => topic.id === topicId) ? topicId : "";
  let where: Prisma.CommunityPostWhereInput = {};
  if (board === "general") {
    where = {
      OR: [
        ...(general ? [{ boardId: general.id }] : []),
        { topicId: null },
      ],
    };
  } else if (board === "reading") {
    const ids = selected && readingIds.includes(selected) ? [selected] : readingIds;
    if (ids.length === 0) return [];
    where = { topicId: { in: ids } };
  } else if (board === "topic") {
    const ids = selected && topicIds.includes(selected) ? [selected] : topicIds;
    if (ids.length === 0) return [];
    where = { topicId: { in: ids } };
  } else if (selected) {
    where = { topicId: selected };
  }
  type ListedPost = {
    id: string;
    title: string;
    content: string;
    authorName: string;
    authorId: string;
    boardNumber: number | null;
    hidden: boolean;
    createdAt: Date;
    topicId: string | null;
    comments: { id: string; postId: string; authorId: string; authorName: string; content: string; createdAt: Date }[];
    topic: { id: string; title: string; room: string } | null;
    board: { name: string } | null;
  };
  const posts = await prisma.communityPost.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: 50,
    include: {
      comments: { orderBy: { createdAt: "asc" } },
      topic: { select: { id: true, title: true, room: true } },
      board: { select: { name: true } },
    },
  }) as ListedPost[];
  return posts.map((post) => {
    const room = post.topic?.room === "reading" ? "reading" : post.topicId ? "topic" : "general";
    return {
      id: post.id,
      title: post.title,
      content: post.content,
      authorName: post.authorName,
      authorId: post.authorId,
      boardNumber: post.boardNumber,
      hidden: post.hidden,
      createdAt: post.createdAt.toISOString(),
      commentCount: post.comments.length,
      room,
      boardName: room === "reading" ? READING_ROOM_NAME : room === "topic" ? TOPIC_ROOM_NAME : post.board?.name || GENERAL_ROOM_NAME,
      topicTitle: post.topic?.title ?? null,
      topicId: post.topic?.id ?? null,
      comments: post.comments.map((comment) => ({
        id: comment.id,
        postId: comment.postId,
        authorId: comment.authorId,
        authorName: comment.authorName,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
      })),
    };
  });
}
