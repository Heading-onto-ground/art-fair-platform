import OpenCallDetailScreen from "@/app/open-calls/[id]/OpenCallDetailScreen";
import { loadPublicOpenCall } from "@/lib/openCall/publicListing";

export default async function OpenCallDetailPage({ params }: { params: { id: string } }) {
  const openCall = await loadPublicOpenCall(params.id).catch((error) => {
    console.error("open call detail for crawlers failed", error);
    return null;
  });
  return <OpenCallDetailScreen params={params} initialOpenCall={openCall} />;
}
