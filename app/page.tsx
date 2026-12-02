import type { Metadata } from "next";
import ArtworkFirstHome from "@/app/components/home/ArtworkFirstHome";
import { historyCopy } from "@/lib/history/locale";
import { websiteJsonLd } from "@/lib/history/seo";
import { loadArtworkHome } from "@/lib/home/loadArtworkHome";
import { historyLocale, pinnedLocale, pinnedPath } from "@/lib/history/requestLocale";
import { pageMetadata, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";
export const runtime = "nodejs";

export async function generateMetadata(): Promise<Metadata> {
  const copy = historyCopy(historyLocale());
  return pageMetadata({
    title: copy.pageTitle,
    description: copy.pageDescription,
    path: "/",
    localeUrl: pinnedLocale(),
  });
}

export default async function HomePage() {
  const locale = historyLocale();
  const home = await loadArtworkHome();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd(`${SITE_URL}${pinnedPath("/")}`)) }} />
      <ArtworkFirstHome
        locale={locale}
        hero={home.hero}
        rest={home.rest}
        exhibitions={home.exhibitions}
        topics={home.community.topics}
        discussions={home.community.discussions}
        calls={home.calls}
      />
    </>
  );
}
