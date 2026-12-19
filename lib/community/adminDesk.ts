import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureLegacyBoards } from "@/lib/community/boardStore";

export type AdminDeskBoard = {
  id: string;
  name: string;
  status: string;
  visibility: string;
  topicId: string | null;
  parentId: string | null;
  sortOrder: number;
};

export type AdminDeskComment = {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  content: string;
  hidden: boolean;
  createdAt: string;
};

export type AdminDeskPost = {
  id: string;
  boardId: string | null;
  boardName: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  commentCount: number;
  hidden: boolean;
  createdAt: string;
  comments: AdminDeskComment[];
};

export function adminBoardId(value: unknown): string {
  const id = String(value ?? "").trim();
  if (!id || id === "all") return "all";
  return id;
}

export async function listAdminCommunityBoards(): Promise<AdminDeskBoard[]> {
  await ensureLegacyBoards();
  const boards = await prisma.communityBoard.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      status: true,
      visibility: true,
      topicId: true,
      parentId: true,
      sortOrder: true,
    },
  });
  return boards;
}

function boardWhere(board: { id: string; topicId: string | null }): Prisma.CommunityPostWhereInput {
  if (board.topicId) {
    return { OR: [{ boardId: board.id }, { topicId: board.topicId }] };
  }
  return { boardId: board.id };
}

export async function listAdminCommunityPosts(boardId: string): Promise<AdminDeskPost[]> {
  await ensureLegacyBoards();
  const boards = await listAdminCommunityBoards();
  const byId = new Map(boards.map((board) => [board.id, board]));
  const selected = boardId !== "all" ? byId.get(boardId) : null;
  if (boardId !== "all" && !selected) return [];

  const where: Prisma.CommunityPostWhereInput = selected ? boardWhere(selected) : {};
  type ListedPost = {
    id: string;
    boardId: string | null;
    title: string;
    content: string;
    authorId: string;
    authorName: string;
    authorRole: string;
    hidden: boolean;
    createdAt: Date;
    topicId: string | null;
    comments: {
      id: string;
      postId: string;
      authorId: string;
      authorName: string;
      authorRole: string;
      content: string;
      hidden: boolean;
      createdAt: Date;
    }[];
    board: { id: string; name: string } | null;
    topic: { id: string; title: string; room: string } | null;
  };
  const posts = (await prisma.communityPost.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: 80,
    include: {
      comments: { orderBy: { createdAt: "asc" } },
      board: { select: { id: true, name: true } },
      topic: { select: { id: true, title: true, room: true } },
    },
  })) as ListedPost[];

  const topicBoardName = new Map(
    boards.filter((board) => board.topicId).map((board) => [board.topicId as string, board.name])
  );

  return posts.map((post) => {
    const boardName =
      post.board?.name ||
      (post.topicId ? topicBoardName.get(post.topicId) : null) ||
      post.topic?.title ||
      "게시판 없음";
    return {
      id: post.id,
      boardId: post.boardId,
      boardName,
      title: post.title,
      content: post.content,
      authorId: post.authorId,
      authorName: post.authorName,
      authorRole: post.authorRole,
      commentCount: post.comments.length,
      hidden: post.hidden,
      createdAt: post.createdAt.toISOString(),
      comments: post.comments.map((comment) => ({
        id: comment.id,
        postId: comment.postId,
        authorId: comment.authorId,
        authorName: comment.authorName,
        authorRole: comment.authorRole,
        content: comment.content,
        hidden: comment.hidden,
        createdAt: comment.createdAt.toISOString(),
      })),
    };
  });
}
