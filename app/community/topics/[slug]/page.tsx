import { notFound } from "next/navigation";
import TopicScreen from "@/app/components/community/TopicScreen";
import { prisma } from "@/lib/prisma";
import { canReadTopic, type TopicAccess } from "@/lib/community/policy";
import { currentCommunityViewer } from "@/lib/community/viewer";

export const dynamic = "force-dynamic";

export default async function CommunityTopicPage({ params }: { params: { slug: string } }) {
  const topic = await prisma.communityTopic.findUnique({
    where: { slug: params.slug },
    select: { id: true, status: true, visibility: true, submissionOpensAt: true, submissionDeadline: true },
  });
  if (!topic) notFound();
  const { topicBoardAllows } = await import("@/lib/community/boardStore");
  if (!(await topicBoardAllows(topic.id, currentCommunityViewer()))) notFound();
  const access: TopicAccess = {
    status: topic.status as TopicAccess["status"],
    visibility: topic.visibility as TopicAccess["visibility"],
    submissionOpensAt: topic.submissionOpensAt,
    submissionDeadline: topic.submissionDeadline,
  };
  if (!canReadTopic(access, currentCommunityViewer())) notFound();
  return <TopicScreen slug={params.slug} />;
}
