import type { Metadata } from "next";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import TopBar from "@/app/components/TopBar";
import ArtistSearch from "@/app/components/home/ArtistSearch";
import InstagramEmbedGrid from "@/app/components/instagram/InstagramEmbedGrid";
import "@/app/components/home/artwork-home.css";
import { artworkHomeCopy } from "@/lib/home/copy";
import { historyCopy } from "@/lib/history/locale";
import { historyLocale, pinnedPath } from "@/lib/history/requestLocale";
import { searchRecentPosts } from "@/lib/instagram/recentSearch";
import { filterCuratedInstagramPosts, loadConsentedInstagramPosts, toPublicEmbeds } from "@/lib/instagram/publicFeed";
import { searchPublicInstagramPosts } from "@/lib/instagram/publicSearch";
import { crawlRobots } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";
export const runtime = "nodejs";

export function generateMetadata(): Metadata {
  const copy = artworkHomeCopy(historyLocale());
  return {
    title: { absolute: copy.searchLead },
    robots: crawlRobots(false, true),
  };
}

export default async function SearchPage({ searchParams }: { searchParams?: { q?: string | string[] } }) {
  const locale = historyLocale();
  const copy = artworkHomeCopy(locale);
  const history = historyCopy(locale);
  const raw = searchParams?.q;
  const query = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const recent = (await filterCuratedInstagramPosts(searchRecentPosts(query))).map((post) => ({
    id: post.id,
    permalink: post.permalink,
    artistName: post.artistName,
    publishedAt: post.publishedAt,
  }));
  const consented = toPublicEmbeds(searchPublicInstagramPosts(query, await loadConsentedInstagramPosts()).items);
  const seen = new Set<string>();
  const posts = [...recent, ...consented].filter((post) => {
    if (seen.has(post.permalink)) return false;
    seen.add(post.permalink);
    return true;
  });

  return (
    <div className="af-page">
      <TopBar locale={locale} />
      <main className="af-wrap mobile-app-main">
        <form className="af-search rob-shell" role="search" action={pinnedPath("/search")} method="get">
          <label className="af-search-lead" htmlFor="recent-search-page">{copy.searchLead}</label>
          <input
            id="recent-search-page"
            name="q"
            defaultValue={query}
            placeholder={copy.searchPlaceholder}
            autoComplete="off"
          />
        </form>
        {posts.length > 0 ? (
          <div className="af-search-results">
            <InstagramEmbedGrid posts={posts} />
          </div>
        ) : (
          <p className="af-search-empty rob-shell">{copy.searchEmpty}</p>
        )}
        <section className="af-history-search rob-shell" aria-labelledby="history-search">
          <h2 id="history-search">{copy.searchHistory}</h2>
          <ArtistSearch
            label={history.searchLabel}
            placeholder={history.searchPlaceholder}
            empty={history.searchEmpty}
            unavailable={history.searchError}
            inputId="history-search-input"
          />
        </section>
      </main>
      <ArtistBottomNav lang={locale} />
    </div>
  );
}
