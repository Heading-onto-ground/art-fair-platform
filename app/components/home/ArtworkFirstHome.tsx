import Link from "next/link";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import ArtistSearch from "@/app/components/home/ArtistSearch";
import { artworkHomeCopy } from "@/lib/home/copy";
import type { HomeCall, HomeDiscussion, HomeExhibition, HomeTopic, HomeWork } from "@/lib/home/loadArtworkHome";
import { historyCopy, type HistoryLocale } from "@/lib/history/locale";
import { homeCopy } from "@/lib/locale/homeCopy";
import { pinnedPath } from "@/lib/history/requestLocale";
import "./artwork-home.css";

const dateLocale: Record<HistoryLocale, string> = {
  en: "en",
  ko: "ko-KR",
  ja: "ja-JP",
  "zh-Hans": "zh-CN",
  "zh-Hant": "zh-TW",
};

function details(work: HomeWork, locale: HistoryLocale) {
  const when = new Intl.DateTimeFormat(dateLocale[locale], { year: "numeric", month: "short", day: "numeric" }).format(new Date(work.createdAt));
  return [work.title, work.medium, work.artistName, work.place, when].filter(Boolean).join(" · ");
}

export default function ArtworkFirstHome({
  locale,
  hero,
  rest,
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
  const search = historyCopy(locale);
  const advancement = homeCopy(locale);
  const href = (path: string) => pinnedPath(path);

  return (
    <div className="af-page">
      <TopBar locale={locale} />
      <main className="af-wrap mobile-app-main">
        <header className="af-masthead">
          <p className="af-kicker">{copy.kicker}</p>
          <h1>ROB.</h1>
          <p className="af-role">Role of Bridge</p>
          <p>{copy.masthead}</p>
        </header>

        <ArtistSearch
          label={search.searchLabel}
          placeholder={search.searchPlaceholder}
          empty={search.searchEmpty}
          unavailable={search.searchError}
        />

        <section className="af-section" aria-labelledby="latest-works">
          <div className="af-section-head">
            <h2 id="latest-works"><span>01</span>{copy.latest}</h2>
            <Link href={href("/now")}>{copy.viewAll} →</Link>
          </div>
          {hero ? (
            <div className="af-stage">
              <article className="af-hero">
                <Link href={href(`/artists/${hero.artistPublicId}`)}>
                  {/* Plain img keeps the file's own ratio. next/image would box or crop it, so the no-img warning stays. */}
                  <img src={`/api/public-artwork/${hero.id}/image`} alt={hero.title || hero.artistName} />
                </Link>
                <p className="af-meta">{details(hero, locale)}</p>
              </article>
              {rest[0] ? (
                <article className="af-companion">
                  <Link href={href(`/artists/${rest[0].artistPublicId}`)}>
                    <img src={`/api/public-artwork/${rest[0].id}/image`} alt={rest[0].title || rest[0].artistName} />
                  </Link>
                  <p className="af-meta">{details(rest[0], locale)}</p>
                </article>
              ) : null}
              {rest.length > 1 ? (
                <div className="af-grid">
                  {rest.slice(1).map((work) => (
                    <article key={work.id}>
                      <Link href={href(`/artists/${work.artistPublicId}`)}>
                        <img src={`/api/public-artwork/${work.id}/image`} alt={work.title || work.artistName} />
                      </Link>
                      <p className="af-meta">{details(work, locale)}</p>
                    </article>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="af-note">{copy.emptyWorks}</p>
          )}
        </section>

        <section className="af-section" aria-labelledby="exhibitions">
          <div className="af-section-head">
            <h2 id="exhibitions"><span>02</span>{copy.exhibitions}</h2>
            <Link href={href("/history/explore")}>{copy.explore} →</Link>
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

        <section className={topics.length > 0 ? "af-section af-live" : "af-section"} aria-labelledby="community">
          <div className="af-section-head">
            <h2 id="community"><span>03</span>{copy.community}</h2>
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
            <h2 id="open-calls"><span>04</span>{copy.openCalls}</h2>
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

        <section className="af-section" aria-labelledby="advancement">
          <div className="af-section-head">
            <h2 id="advancement"><span>05</span>{copy.advancement}</h2>
          </div>
          <ul className="af-steps">
            <li>{advancement.stepPortfolio}</li>
            <li>{advancement.stepPractice}</li>
            <li>{advancement.stepGalleries}</li>
            <li>{advancement.stepApplication}</li>
          </ul>
          <p className="af-note">{advancement.pilotNote}</p>
        </section>
      </main>
      <ArtistBottomNav lang={locale} activeTab="home" />
    </div>
  );
}
