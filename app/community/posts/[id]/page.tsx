import PostScreen from "@/app/components/community/PostScreen";

export const dynamic = "force-dynamic";

export default function CommunityPostPage({ params }: { params: { id: string } }) {
  return <PostScreen id={params.id} />;
}
