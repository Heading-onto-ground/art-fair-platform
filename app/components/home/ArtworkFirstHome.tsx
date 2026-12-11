import Link from "next/link";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import InstagramEmbedGrid from "@/app/components/instagram/InstagramEmbedGrid";
import { artworkHomeCopy } from "@/lib/home/copy";
import type { HomeCall, HomePost, HomeWork } from "@/lib/home/loadArtworkHome";
import { publishedInstagramEmbeds } from "@/lib/instagram/publicEmbeds";
import type { HistoryLocale } from "@/lib/history/locale";
import { pinnedPath } from "@/lib/history/requestLocale";
import "./artwork-home.css";

function dotted(value: string) {
  const day = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.replace(/-/g, ".") : null;
}

export default function ArtworkFirstHome({
  locale,
  posts,
  calls,
}: {
  locale: HistoryLocale;
  hero: HomeWork | null;
  rest: HomeWork[];
  posts: HomePost[];
  calls: HomeCall[];
}) {
  const copy = artworkHomeCopy(locale);
  const href = (path: string) => pinnedPath(path);
  const embeds = publishedInstagramEmbeds();

  return (
    <div className="af-page">
      <TopBar locale={locale} />
      <main className="af-wrap mobile-app-main">
        <section className="af-section" aria-labelledby="latest-works">
          <div className="rob-shell">
            <Link className="af-search-lead" href={href("/search")}>
              <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M10.2 10.2 13.2 13.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <span>{copy.searchLead}</span>
            </Link>
            <div className="af-section-head">
              <h2 id="latest-works">{copy.latest}</h2>
              <Link href={href("/now")}>{copy.viewAll} →</Link>
            </div>
          </div>
          <div className="af-home-works">
            <InstagramEmbedGrid posts={embeds} />
          </div>
        </section>

        <div className="rob-shell">
        {posts.length > 0 ? (
          <section className="af-section" aria-labelledby="community">
            <div className="af-section-head">
              <h2 id="community">{copy.community}</h2>
              <Link href="/community">{copy.viewAll} →</Link>
            </div>
            <div className="af-posts">
              {posts.map((post) => {
                const when = dotted(post.createdAt);
                return (
                  <Link key={post.id} className="af-post" href={`/community/posts/${post.id}`}>
                    <strong>{post.title}</strong>
                    <span className="af-count" aria-label={`${copy.comments} ${post.commentCount}`}>{post.commentCount}</span>
                    <span className="af-post-meta">{[post.board, when].filter(Boolean).join(" · ")}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {calls.length > 0 ? (
          <section className="af-section" aria-labelledby="open-calls">
            <div className="af-section-head">
              <h2 id="open-calls">{copy.openCalls}</h2>
              <Link href={href("/open-calls")}>{copy.viewAll} →</Link>
            </div>
            <div className="af-calls">
              {calls.map((call) => (
                <Link key={call.id} className="af-call" href={href(`/open-calls/${call.id}`)}>
                  {[call.city, call.country].filter(Boolean).length > 0 ? (
                    <span className="af-call-place">{[call.city, call.country].filter(Boolean).join(" · ")}</span>
                  ) : null}
                  <strong>{call.title}</strong>
                  <span>{copy.deadline} {dotted(call.deadline)}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
        </div>
      </main>
      <ArtistBottomNav lang={locale} activeTab="home" />
    </div>
  );
}
