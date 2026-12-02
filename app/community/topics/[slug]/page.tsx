import TopicScreen from "@/app/components/community/TopicScreen";

export const dynamic = "force-dynamic";

export default function CommunityTopicPage({ params }: { params: { slug: string } }) {
  return <TopicScreen slug={params.slug} />;
}
