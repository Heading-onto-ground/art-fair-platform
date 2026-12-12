import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextBoardNumber } from "@/lib/community/boardList";
import { existingRequestOrConflict } from "@/lib/community/idempotency";

type NumberedPostData = {
  topicId?: string | null;
  authorId: string;
  authorName: string;
  authorRole: string;
  category: string;
  kind: string;
  title: string;
  content: string;
  imageUrl: string | null;
  imageUrls: string[];
  pinned?: boolean;
  idempotencyKey?: string | null;
};

export async function createNumberedCommunityPost(boardId: string, data: NumberedPostData) {
  try {
    return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${boardId})::bigint)`;
    if (data.idempotencyKey) {
      const lock = `${data.authorId}|${data.idempotencyKey}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lock})::bigint)`;
      const byKey = await tx.communityPost.findFirst({
        where: { authorId: data.authorId, idempotencyKey: data.idempotencyKey },
      });
      if (byKey) return existingRequestOrConflict(byKey, { title: data.title, content: data.content, imageUrls: data.imageUrls });
    }
    const aggregate = await tx.communityPost.aggregate({
      where: { boardId },
      _max: { boardNumber: true },
    });
    const boardNumber = nextBoardNumber(aggregate._max.boardNumber);
    return tx.communityPost.create({
      data: {
        ...data,
        boardId,
        boardNumber,
      },
    });
    });
  } catch (error) {
    if (!data.idempotencyKey || !isUniqueConflict(error)) throw error;
    const existing = await prisma.communityPost.findFirst({
      where: { authorId: data.authorId, idempotencyKey: data.idempotencyKey },
    });
    if (existing) return existingRequestOrConflict(existing, { title: data.title, content: data.content, imageUrls: data.imageUrls });
    throw error;
  }
}

function isUniqueConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}
