"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, extraTopicText, formatTopicPeriod } from "@/lib/community/copy";
import { formatBoardDate, isNewBoardPost, type BoardSearchField } from "@/lib/community/boardList";
import { shareCommunityPostInBrowser } from "@/lib/community/sharePost";
import { colors, F } from "@/lib/design";
import { buttonStyle } from "@/app/components/community/CommunityChrome";
import { communityBoardKey, READING_ROOM_NAME, TOPIC_ROOM_NAME } from "@/lib/community/rooms";

type Board = {
  id: string;
  name: string;
  description: string;
  boardType: string;
  status: string;
  topicSlug: string | null;
};

type TopicCard = {
  slug: string;
  title: string;
  description: string;
  question: string;
  coverImage?: string | null;
  bookAuthor?: string | null;
  participationNote?: string | null;
  startsAt: string | null;
  discussionEndsAt: string | null;
  room?: string | null;
};

type ListPost = {
  id: string;
  boardNumber: number | null;
  title: string;
  authorName: string;
  createdAt: string;
  commentCount: number;
  viewCount: number;
  hasImage: boolean;
};

type Detail = {
  board: Board & { canWrite: boolean };
  posts: ListPost[];
  page: number;
  totalPages: number;
  total: number;
  q: string;
  field: BoardSearchField;
};

type MenuId = "topic" | "reading" | "general";

function readField(value: string | null): BoardSearchField {
  return value === "title" || value === "content" || value === "author" ? value : "all";
}

function listKey(boardId: string, page: string, q: string, field: BoardSearchField) {
  return `${boardId}|${page}|${q}|${field}`;
}

function PhotoMark() {
  return (
    <svg className="board-photo" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <rect x="1" y="2.5" width="12" height="9" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="5" cy="6" r="1" fill="currentColor" />
      <path d="M2.5 10.5 L5.5 7.5 L8 9.5 L10 7 L12 9.5" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export default function BoardShell() {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const params = useSearchParams();
  const [menu, setMenu] = useState<MenuId>(communityBoardKey(params.get("board")));
  const [page, setPage] = useState(params.get("page") || "1");
  const [q, setQ] = useState(params.get("q") || "");
  const [field, setField] = useState<BoardSearchField>(readField(params.get("field")));
  const [menuOpen, setMenuOpen] = useState(false);
  const [boards, setBoards] = useState<Board[]>([]);
  const [topics, setTopics] = useState<TopicCard[]>([]);
  const [topicsLoaded, setTopicsLoaded] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [draftQ, setDraftQ] = useState(params.get("q") || "");
  const [draftField, setDraftField] = useState<BoardSearchField>(readField(params.get("field")));
  const [message, setMessage] = useState("");
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const listCache = useRef(new Map<string, Detail>());
  const ko = lang === "ko";

  useEffect(() => {
    setDraftQ(q);
    setDraftField(field);
  }, [q, field]);

  useEffect(() => {
    function syncFromHistory() {
      const url = new URL(window.location.href);
      setMenu(communityBoardKey(url.searchParams.get("board")));
      setPage(url.searchParams.get("page") || "1");
      setQ(url.searchParams.get("q") || "");
      setField(readField(url.searchParams.get("field")));
    }
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/community/boards", { credentials: "include" }).then((res) => res.json()),
      fetch("/api/community/topics?view=home", { credentials: "include" }).then((res) => res.json()),
    ])
      .then(([boardData, topicData]) => {
        const nextBoards = Array.isArray(boardData.boards) ? boardData.boards as Board[] : [];
        const nextTopics = Array.isArray(topicData.topics) ? topicData.topics as TopicCard[] : [];
        setBoards(nextBoards);
        setTopics(nextTopics);
        setTopicsLoaded(true);
        if (nextBoards.length === 0) setReady(true);
      })
      .catch(() => {
        setTopicsLoaded(true);
        setMessage(ko ? "게시판을 불러오지 못했습니다." : "Boards could not be loaded.");
      });
  }, [ko]);

  const topicBoard = boards.find((board) => board.name === TOPIC_ROOM_NAME)
    ?? boards.find((board) => board.topicSlug && board.name !== READING_ROOM_NAME)
    ?? null;
  const readingBoard = boards.find((board) => board.name === READING_ROOM_NAME) ?? null;
  const generalBoard = boards.find((board) => !board.topicSlug && board.name === "자유게시판")
    ?? boards.find((board) => !board.topicSlug && board.boardType !== "ARTWORK" && board.status !== "ARCHIVED" && board.name !== READING_ROOM_NAME)
    ?? null;
  const selected = menu === "general" ? generalBoard : menu === "reading" ? readingBoard : topicBoard;
  const topic = topics.find((item) => item.slug === topicBoard?.topicSlug)
    ?? topics.find((item) => item.room !== "reading")
    ?? null;
  const readingTopic = topics.find((item) => item.slug === readingBoard?.topicSlug)
    ?? topics.find((item) => item.room === "reading")
    ?? null;
  const shownTopic = menu === "reading" ? readingTopic : topic;
  const period = shownTopic ? formatTopicPeriod(shownTopic.startsAt, shownTopic.discussionEndsAt, lang) : "";
  const topicBody = shownTopic ? extraTopicText(shownTopic.title, shownTopic.description, shownTopic.question) : "";
  const readingGuide = menu === "reading" && shownTopic?.participationNote && shownTopic.participationNote.trim() && shownTopic.participationNote.trim() !== shownTopic.title.trim()
    ? shownTopic.participationNote.trim()
    : "";

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setReady(boards.length > 0 || topics.length > 0);
      return;
    }
    const key = listKey(selected.id, page, q, field);
    const cached = listCache.current.get(key);
    if (cached) setDetail(cached);
    let cancelled = false;
    const search = new URLSearchParams({ page, field });
    if (q) search.set("q", q);
    fetch(`/api/community/boards/${selected.id}?${search.toString()}`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.board) {
          listCache.current.set(key, data as Detail);
          setDetail(data as Detail);
          const nextPage = Number(data.page) + 1;
          if (nextPage <= Number(data.totalPages)) {
            const nextKey = listKey(selected.id, String(nextPage), q, field);
            if (!listCache.current.has(nextKey)) {
              const nextSearch = new URLSearchParams({ page: String(nextPage), field });
              if (q) nextSearch.set("q", q);
              fetch(`/api/community/boards/${selected.id}?${nextSearch.toString()}`, { credentials: "include" })
                .then((res) => res.json())
                .then((next) => {
                  if (next.board) listCache.current.set(nextKey, next as Detail);
                })
                .catch(() => {});
            }
          }
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, page, q, field]);

  function openList(next: MenuId, nextPage = "1", nextQ = "", nextField: BoardSearchField = "all") {
    const chosenPage = nextPage && nextPage !== "1" ? nextPage : "1";
    const query = nextQ.trim();
    setMenu(next);
    setPage(chosenPage);
    setQ(query);
    setField(nextField);
    setMenuOpen(false);
    setMessage("");
    const url = new URL(window.location.href);
    url.searchParams.set("board", next);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (nextField !== "all") url.searchParams.set("field", nextField);
    else url.searchParams.delete("field");
    if (chosenPage !== "1") url.searchParams.set("page", chosenPage);
    else url.searchParams.delete("page");
    window.history.pushState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
  }

  const items: { id: MenuId; label: string }[] = [
    { id: "topic", label: copy.topics },
    { id: "reading", label: copy.readingBoard },
    { id: "general", label: copy.generalBoard },
  ];
  // eslint-disable-next-line react-hooks/refs -- cache is filled by effects and read to paint the current list
  const cachedDetail = selected ? listCache.current.get(listKey(selected.id, page, q, field)) ?? null : null;
  const sameBoard = Boolean(detail && selected && detail.board.id === selected.id);
  const exact = Boolean(cachedDetail) || Boolean(sameBoard && detail && detail.page === Number(page) && detail.q === q && detail.field === field);
  const shown = cachedDetail ?? (exact && detail ? detail : sameBoard ? detail : null);
  const stale = Boolean(shown && !exact);
  const canWrite = menu === "reading" && !readingTopic
    ? false
    : Boolean((shown ?? detail)?.board.canWrite && (shown ?? detail)?.board.boardType !== "GROUP");
  const posts = shown?.posts ?? [];
  const searching = q.trim().length > 0;

  const tree = (
    <nav aria-label={ko ? "게시판" : "Boards"} style={{ borderRight: `1px solid ${colors.border}` }}>
      <div style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: colors.textMuted, padding: "8px 12px 12px" }}>
        {ko ? "게시판" : "Boards"}
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => openList(item.id)}
          style={{
            display: "block",
            width: "100%",
            textAlign: "left",
            border: "none",
            borderLeft: menu === item.id ? "2px solid #C83228" : "2px solid transparent",
            background: menu === item.id ? "#F4F0E8" : "transparent",
            color: colors.textPrimary,
            fontFamily: F,
            fontSize: 14,
            padding: "10px 12px",
            cursor: "pointer",
            textTransform: "none",
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="community-page" style={{ minHeight: "100vh", background: "transparent", color: colors.textPrimary }}>
      <TopBar />
      <main className="rob-shell" style={{ padding: "28px 0 96px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-end" }}>
          <div>
            <h1 style={{ fontFamily: F, fontSize: "clamp(28px, 4vw, 36px)", fontWeight: 500, letterSpacing: "-0.03em", margin: 0 }}>{copy.community}</h1>
            <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "8px 0 0" }}>{copy.communityLead}</p>
          </div>
          <button type="button" className="board-menu-toggle" onClick={() => setMenuOpen((value) => !value)} style={{ ...buttonStyle, whiteSpace: "nowrap", letterSpacing: 0, textTransform: "none", fontSize: 13 }}>
            {ko ? "게시판" : "Boards"}
          </button>
        </div>
        <div className="board-layout" style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 28, marginTop: 20, alignItems: "start" }}>
          <aside className={menuOpen ? "board-tree open" : "board-tree"}>{tree}</aside>
          <section>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                {menu === "general" ? (
                  <h2 style={{ fontFamily: F, fontSize: 20, fontWeight: 500, letterSpacing: "-0.02em", margin: 0 }}>{copy.generalBoard}</h2>
                ) : (
                  <>
                    <div style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: colors.accent }}>{menu === "reading" ? copy.currentBook : copy.currentTopic}</div>
                    {period && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "6px 0 0" }}>{period}</p>}
                    {shownTopic ? (
                      <>
                        {menu === "reading" && shownTopic.coverImage && (
                          <img src={shownTopic.coverImage} alt="" style={{ width: 112, height: 156, objectFit: "cover", marginTop: 10, background: "#F3EFE8" }} />
                        )}
                        <h2 style={{ fontFamily: F, fontSize: 20, fontWeight: 500, letterSpacing: "-0.02em", margin: "8px 0 0" }}>{shownTopic.title}</h2>
                        {menu === "reading" && shownTopic.bookAuthor && (
                          <p style={{ fontFamily: F, fontSize: 14, margin: "6px 0 0" }}>{copy.bookAuthor} {shownTopic.bookAuthor}</p>
                        )}
                        {topicBody && <p style={{ fontFamily: F, fontSize: 14, lineHeight: 1.6, margin: "8px 0 0" }}>{topicBody}</p>}
                        {readingGuide && readingGuide !== topicBody && (
                          <p style={{ fontFamily: F, fontSize: 14, lineHeight: 1.6, margin: "8px 0 0" }}>{readingGuide}</p>
                        )}
                      </>
                    ) : topicsLoaded ? (
                      <p style={{ fontFamily: F, fontSize: 15, lineHeight: 1.6 }}>{menu === "reading" ? copy.emptyReading : copy.emptyTopics}</p>
                    ) : null}
                  </>
                )}
              </div>
              {canWrite && (
                <Link href={`/community/write?board=${menu}`} className="board-write" style={{ ...buttonStyle, textDecoration: "none", whiteSpace: "nowrap" }}>
                  {menu === "reading" ? copy.writeReview : copy.write}
                </Link>
              )}
            </div>

            {!shown && (
              <div style={{ display: "grid", gap: 10, marginTop: 18 }} aria-hidden="true">
                <div style={{ height: 16, width: "72%", background: "#EFEAE3" }} />
                <div style={{ height: 16, width: "58%", background: "#EFEAE3" }} />
                <div style={{ height: 16, width: "64%", background: "#EFEAE3" }} />
              </div>
            )}
            {shown && (
              <div className={stale ? "board-index pending" : "board-index"} style={{ marginTop: 18 }}>
                <div className="board-head">
                  <span>{copy.numberColumn}</span>
                  <span>{copy.titleColumn}</span>
                  <span>{copy.authorColumn}</span>
                  <span>{copy.dateColumn}</span>
                  <span>{copy.viewsColumn}</span>
                </div>
                {posts.length > 0 ? posts.map((post) => (
                  <article key={post.id} className="board-row">
                    <div className="board-main">
                      <span className="num">{post.boardNumber ?? ""}</span>
                      <div className="board-title">
                        <Link href={`/community/posts/${post.id}`}>{post.title}</Link>
                        {post.commentCount > 0 && <span className="count" aria-label={`${copy.commentCountLabel} ${post.commentCount}`}>[{post.commentCount}]</span>}
                        {post.hasImage && <span className="photo" title={copy.photoMark}><PhotoMark /></span>}
                        {isNewBoardPost(post.createdAt) && <span className="new">{copy.newMark}</span>}
                        <button
                          type="button"
                          className="board-share"
                          aria-label={`${copy.share} ${post.title}`}
                          onClick={() => {
                            shareCommunityPostInBrowser(post.id, post.title)
                              .then((result) => {
                                if (result !== "copied") return;
                                setCopiedPostId(post.id);
                                window.setTimeout(() => setCopiedPostId((current) => current === post.id ? null : current), 2000);
                              })
                              .catch(() => setMessage(copy.shareFailed));
                          }}
                        >
                          {copiedPostId === post.id ? copy.shareCopied : copy.share}
                        </button>
                      </div>
                    </div>
                    <div className="board-meta">
                      <span className="author">{post.authorName}</span>
                      <time className="date" dateTime={post.createdAt}>{formatBoardDate(post.createdAt)}</time>
                      <span className="views"><span className="view-label">{copy.viewsColumn} </span>{post.viewCount}</span>
                    </div>
                  </article>
                )) : ready && exact ? (
                  <p style={{ fontFamily: F, color: colors.textMuted, margin: "14px 0" }}>{searching ? copy.searchEmpty : copy.emptyPosts}</p>
                ) : null}
              </div>
            )}

            {shown && shown.totalPages > 1 && (
              <nav aria-label={ko ? "페이지" : "Pages"} className="board-pages">
                <button type="button" disabled={shown.page <= 1} onClick={() => openList(menu, String(shown.page - 1), q, field)}>{copy.prevPage}</button>
                {Array.from({ length: shown.totalPages }, (_, index) => index + 1).map((number) => (
                  <button key={number} type="button" aria-current={number === shown.page ? "page" : undefined} onClick={() => openList(menu, String(number), q, field)}>{number}</button>
                ))}
                <button type="button" disabled={shown.page >= shown.totalPages} onClick={() => openList(menu, String(shown.page + 1), q, field)}>{copy.nextPage}</button>
              </nav>
            )}

            {shown && (
              <form
                className="board-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  openList(menu, "1", draftQ.trim(), draftField);
                }}
              >
                <select aria-label={copy.searchAll} value={draftField} onChange={(event) => setDraftField(event.target.value as BoardSearchField)}>
                  <option value="all">{copy.searchAll}</option>
                  <option value="title">{copy.searchTitle}</option>
                  <option value="content">{copy.searchContent}</option>
                  <option value="author">{copy.searchAuthor}</option>
                </select>
                <input value={draftQ} onChange={(event) => setDraftQ(event.target.value)} placeholder={copy.searchPlaceholder} />
              </form>
            )}

            {shown && !canWrite && (
              <p style={{ fontFamily: F, fontSize: 13 }}>
                <Link href={`/login?redirect=${encodeURIComponent(`/community?board=${menu}`)}`} style={{ color: colors.textPrimary }}>{copy.login}</Link>
                {" · "}{copy.loginHint}
              </p>
            )}
            {message && <p style={{ fontFamily: F, color: colors.error }}>{message}</p>}
          </section>
        </div>
      </main>
      <ArtistBottomNav lang={lang} activeTab="community" />
      <style jsx global>{`
        .board-menu-toggle { display: none; }
        .board-index.pending { opacity: 0.45; }
        .board-head, .board-row { display: grid; grid-template-columns: 52px minmax(0, 1fr) 112px 96px 48px; column-gap: 12px; align-items: center; }
        .board-head { font-family: ${F}; font-size: 12px; color: ${colors.textMuted}; border-bottom: 1px solid ${colors.border}; padding: 8px 0; }
        .board-head span:first-child, .board-head span:last-child { text-align: right; }
        .board-row { min-height: 40px; padding: 7px 0; border-bottom: 1px solid ${colors.borderLight}; font-family: ${F}; font-size: 14px; }
        .board-main, .board-meta { display: contents; }
        .num, .views, .date { font-variant-numeric: tabular-nums; }
        .num, .views { text-align: right; }
        .board-title { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
        .board-title a { flex: 1; min-width: 0; color: inherit; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .board-title a:hover { text-decoration: underline; }
        .count { color: ${colors.textMuted}; font-size: 12px; flex: none; }
        .photo { color: ${colors.textMuted}; display: inline-flex; flex: none; }
        .new { color: ${colors.signal}; font-size: 10px; letter-spacing: 0.08em; flex: none; }
        .board-share { flex: none; margin-left: auto; height: 26px; padding: 0 8px; border: 1px solid ${colors.border}; background: #fff; color: ${colors.textPrimary}; font-family: ${F}; font-size: 12px; cursor: pointer; }
        .author, .date { color: ${colors.textSecondary}; font-size: 13px; }
        .author { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .view-label { display: none; }
        .board-pages { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-top: 18px; }
        .board-pages button { min-width: 32px; height: 32px; border: 1px solid ${colors.border}; background: transparent; font-family: ${F}; font-size: 13px; color: ${colors.textPrimary}; cursor: pointer; }
        .board-pages button[aria-current="page"] { background: #1A1A1A; color: #FDFBF7; border-color: #1A1A1A; }
        .board-pages button:disabled { color: ${colors.textLight}; cursor: default; }
        .board-search { display: flex; gap: 8px; justify-content: center; margin-top: 16px; }
        .board-search select, .board-search input { height: 36px; border: 1px solid ${colors.border}; background: #fff; font-family: ${F}; font-size: 13px; color: ${colors.textPrimary}; padding: 0 10px; }
        .board-search input { width: min(280px, 56vw); }
        @media (max-width: 800px) {
          .board-layout { grid-template-columns: 1fr !important; }
          .board-menu-toggle { display: inline-flex; }
          .board-tree { display: none; }
          .board-tree.open { display: block; border: 1px solid ${colors.border}; margin-bottom: 16px; }
          .board-head { display: none; }
          .board-row { display: block; min-height: 0; padding: 10px 0; }
          .board-main, .board-meta { display: flex; gap: 8px; align-items: baseline; }
          .board-meta { margin-top: 3px; }
          .board-title { flex: 1; min-width: 0; }
          .board-title a { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
          .num { text-align: left; flex: none; color: ${colors.textMuted}; }
          .author { flex: none; max-width: 42%; }
          .date { flex: none; }
          .views { margin-left: auto; text-align: right; }
          .view-label { display: inline; }
          .board-write { align-self: flex-start; }
        }
      `}</style>
    </div>
  );
}
