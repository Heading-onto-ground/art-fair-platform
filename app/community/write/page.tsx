import { Suspense } from "react";
import ComposeScreen from "@/app/components/community/ComposeScreen";

export const dynamic = "force-dynamic";

export default function CommunityWritePage() {
  return (
    <Suspense fallback={null}>
      <ComposeScreen mode="create" />
    </Suspense>
  );
}
