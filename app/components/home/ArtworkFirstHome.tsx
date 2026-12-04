import Link from "next/link";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import InstagramEmbedGrid from "@/app/components/instagram/InstagramEmbedGrid";
import { artworkHomeCopy } from "@/lib/home/copy";
import type { HomeCall, HomeDiscussion, HomeExhibition, HomeTopic, HomeWork } from "@/lib/home/loadArtworkHome";
import { publishedInstagramEmbeds } from "@/lib/instagram/publicEmbeds";
import type { HistoryLocale } from "@/lib/history/locale";
import { pinnedPath } from "@/lib/history/requestLocale";
import "./artwork-home.css";

export default function ArtworkFirstHome({
  locale,
  exhibitions,
  topics,
  discussions,
  calls,
}: {
  locale: HistoryLocale;
  hero: HomeWork | null;
  rest: HomeWork[];
  exhibitions: HomeExhibition[];
  topics: HomeTopic[];
  discussions: HomeDiscussion[];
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
          <div className="af-section-head">
            <h2 id="latest-works">{copy.latest}</h2>
            <Link href={href("/now")}>{copy.viewAll} →</Link>
          </div>
          <InstagramEmbedGrid posts={embeds} />
        </section>

        <section className={topics.length > 0 ? "af-section af-live" : "af-section"} aria-labelledby="community">
          <div className="af-section-head">
            <h2 id="community">{copy.community}</h2>
            <Link href="/community">{copy.viewAll} →</Link>
          </div>
          {topics.length > 0 || discussions.length > 0 ? (
            <div className="af-records">
              {topics.map((topic) => (
                <Link key={topic.slug} className="af-record" href={`/community/topics/${topic.slug}`}>
                  <strong>{topic.title}</strong>
                </Link>
              ))}
              {discussions.map((post) => (
                <Link key={post.id} className="af-record" href={`/community/posts/${post.id}`}>
                  <strong>{post.title}</strong>
                  <span>{post.authorName}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </section>

        <section className="af-section" aria-labelledby="open-calls">
          <div className="af-section-head">
            <h2 id="open-calls">{copy.openCalls}</h2>
            <Link href={href("/open-calls")}>{copy.viewAll} →</Link>
          </div>
          {calls.length > 0 ? (
            <div className="af-records">
              {calls.map((call) => (
                <Link key={call.id} className="af-record" href={href("/open-calls")}>
                  <strong>{call.title}</strong>
                  <span>{[call.organizerName, call.place].filter(Boolean).join(" · ")}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </section>

        <section className="af-section af-quiet" aria-labelledby="exhibitions">
          <div className="af-section-head">
            <h2 id="exhibitions">{copy.exhibitions}</h2>
            <Link href={href("/history/explore")}>{copy.viewAll} →</Link>
          </div>
          {exhibitions.length > 0 ? (
            <div className="af-records">
              {exhibitions.map((exhibition) => (
                <Link key={`${exhibition.title}-${exhibition.year ?? "year"}`} className="af-record" href={href("/history/explore")}>
                  <strong>{exhibition.title}</strong>
                  <span>{[exhibition.year, exhibition.place].filter(Boolean).join(" · ")}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </section>

      </main>
      <ArtistBottomNav lang={locale} activeTab="home" />
    </div>
  );
}
