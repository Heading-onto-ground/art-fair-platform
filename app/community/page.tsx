import { redirect } from "next/navigation";
import CommunityHome from "@/app/components/community/CommunityHome";

export const dynamic = "force-dynamic";

export default function CommunityPage({ searchParams }: { searchParams?: { cat?: string } }) {
  if (searchParams?.cat) {
    redirect(`/community/board?cat=${encodeURIComponent(searchParams.cat)}`);
  }
  return <CommunityHome />;
}
