import type { Metadata } from "next";
import OpenCallsScreen from "@/app/open-calls/OpenCallsScreen";
import { loadIndexableOpenCalls } from "@/lib/openCall/publicListing";
import { openCallListSeo } from "@/lib/openCall/seoCopy";
import { historyLocale, pinnedLocale } from "@/lib/history/requestLocale";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const copy = openCallListSeo(historyLocale());
  return pageMetadata({
    title: copy.title,
    description: copy.description,
    path: "/open-calls",
    localeUrl: pinnedLocale(),
  });
}

export default async function OpenCallsPage() {
  const openCalls = await loadIndexableOpenCalls().catch((error) => {
    console.error("open call list for crawlers failed", error);
    return [];
  });
  return <OpenCallsScreen initialOpenCalls={openCalls.length > 0 ? openCalls : undefined} />;
}
