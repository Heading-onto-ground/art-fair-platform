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

export default function SearchPage({ searchParams }: { searchParams?: { q?: string | string[] } }) {
  const locale = historyLocale();
  const copy = artworkHomeCopy(locale);
  const history = historyCopy(locale);
  const raw = searchParams?.q;
  const query = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const posts = searchRecentPosts(query).map((post) => ({
    id: post.id,
    permalink: post.permalink,
    artistName: post.artistName,
    publishedAt: post.publishedAt,
  }));

  return (
    <div className="af-page">
      <TopBar locale={locale} />
      <main className="af-wrap rob-shell mobile-app-main">
        <form className="af-search" role="search" action={pinnedPath("/search")} method="get">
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
          <div className="af-search-results gallery-hall">
            <InstagramEmbedGrid posts={posts} />
            <div className="gallery-floor" aria-hidden="true" />
          </div>
        ) : (
          <p className="af-search-empty">{copy.searchEmpty}</p>
        )}
        <section className="af-history-search" aria-labelledby="history-search">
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
