import { redirect } from "next/navigation";
import { Suspense } from "react";
import BoardShell from "@/app/components/community/BoardShell";

export const dynamic = "force-dynamic";

export default function CommunityPage({ searchParams }: { searchParams?: { cat?: string } }) {
  if (searchParams?.cat) {
    redirect(`/community/board?cat=${encodeURIComponent(searchParams.cat)}`);
  }
  return (
    <Suspense fallback={null}>
      <BoardShell />
    </Suspense>
  );
}
