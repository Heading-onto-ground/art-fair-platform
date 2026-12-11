import { notFound } from "next/navigation";
import PostScreen from "@/app/components/community/PostScreen";
import { getPost, serializePost } from "@/app/data/community";
import { prisma } from "@/lib/prisma";
import { canReadPost, canReadTopic, type TopicAccess } from "@/lib/community/policy";
import { currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export default async function CommunityTopicPostPage({ params }: { params: { id: string } }) {
  const post = await getPost(params.id);
  if (!post) notFound();
  const viewer = currentCommunityViewer();
  const topic = post.topicId
    ? await prisma.communityTopic.findUnique({
        where: { id: post.topicId },
        select: { slug: true, title: true, status: true, visibility: true, submissionOpensAt: true, submissionDeadline: true, room: true },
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
  if (access && !canReadTopic(access, viewer)) notFound();
  if (!canReadPost(post, access, viewer)) notFound();
  const { boardAllows, topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await boardAllows(post.boardId, viewer))) notFound();
  if (post.topicId && !(await topicBoardAllows(post.topicId, viewer))) notFound();
  return (
    <PostScreen
      id={params.id}
      initialPost={serializePost(post, viewer.userId ?? undefined)}
      initialTopic={topic ? { slug: topic.slug, title: topic.title, status: topic.status, room: topic.room } : null}
    />
  );
}
