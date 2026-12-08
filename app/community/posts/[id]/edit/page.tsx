import { Suspense } from "react";
import ComposeScreen from "@/app/components/community/ComposeScreen";

export const dynamic = "force-dynamic";

export default function CommunityEditPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={null}>
      <ComposeScreen mode="edit" postId={params.id} />
    </Suspense>
  );
}
