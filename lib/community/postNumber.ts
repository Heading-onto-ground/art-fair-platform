import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextBoardNumber } from "@/lib/community/boardList";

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
};

export async function createNumberedCommunityPost(boardId: string, data: NumberedPostData) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${boardId})::bigint)`;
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
}
