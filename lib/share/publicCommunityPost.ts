import { getPost } from "@/app/data/community";
import { boardAllows, topicBoardAllows } from "@/lib/community/boardStore";
import { canReadPost, canReadTopic, type TopicAccess } from "@/lib/community/policy";
import { visiblePostImages } from "@/lib/community/postImages";
import { prisma } from "@/lib/prisma";

export type PublicSharePost = {
  id: string;
  title: string;
  content: string;
  authorName: string;
  authorRole: string;
  imageUrl: string | null;
  updatedAt: Date | string | number;
};

/** Anonymous reader only. Private or member-only posts return null. */
export async function loadPublicSharePost(id: string): Promise<PublicSharePost | null> {
  const post = await getPost(id);
  if (!post) return null;
  const viewer = { userId: null, role: null, isAdmin: false };
  const topic = post.topicId
    ? await prisma.communityTopic.findUnique({
        where: { id: post.topicId },
        select: {
          status: true,
          visibility: true,
          submissionOpensAt: true,
          submissionDeadline: true,
        },
      })
    : null;
  const access: TopicAccess | null = topic
    ? {
        status: topic.status as TopicAccess["status"],
        visibility: topic.visibility as TopicAccess["visibility"],
        submissionOpensAt: topic.submissionOpensAt,
        submissionDeadline: topic.submissionDeadline,
      }
    : null;
  if (access && !canReadTopic(access, viewer)) return null;
  if (!canReadPost(post, access, viewer)) return null;
  if (!(await boardAllows(post.boardId, viewer))) return null;
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) return null;

  return {
    id: post.id,
    title: post.title,
    content: post.content,
    authorName: post.authorName,
    authorRole: post.authorRole,
    imageUrl: visiblePostImages(post.imageUrls, post.imageUrl)[0] ?? null,
    updatedAt: post.updatedAt,
  };
}
