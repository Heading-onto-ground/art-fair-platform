"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, extraTopicText, formatTopicPeriod } from "@/lib/community/copy";
import { colors, F } from "@/lib/design";
import { buttonStyle, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";
import PostImagePicker from "@/app/components/community/PostImagePicker";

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
  startsAt: string | null;
  discussionEndsAt: string | null;
};

type Detail = {
  board: Board & { canWrite: boolean };
  posts: { id: string; title: string; authorName: string; createdAt: string; commentCount: number }[];
};

type MenuId = "topic" | "general";

export default function BoardShell() {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const params = useSearchParams();
  const requested = params.get("board") === "general" ? "general" : "topic";
  const [menu, setMenu] = useState<MenuId>(requested);
  const [menuOpen, setMenuOpen] = useState(false);
  const [boards, setBoards] = useState<Board[]>([]);
  const [topics, setTopics] = useState<TopicCard[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const ko = lang === "ko";

  useEffect(() => {
    setMenu(requested);
  }, [requested]);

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
        if (nextBoards.length === 0) setReady(true);
      })
      .catch(() => setMessage(ko ? "게시판을 불러오지 못했습니다." : "Boards could not be loaded."));
  }, [ko]);

  const topicBoard = boards.find((board) => board.topicSlug) ?? null;
  const generalBoard = boards.find((board) => !board.topicSlug && board.name === "자유게시판")
    ?? boards.find((board) => !board.topicSlug && board.boardType !== "ARTWORK" && board.status !== "ARCHIVED")
    ?? null;
  const selected = menu === "general" ? generalBoard : topicBoard;
  const topic = topics.find((item) => item.slug === topicBoard?.topicSlug) ?? topics[0] ?? null;
  const period = topic ? formatTopicPeriod(topic.startsAt, topic.discussionEndsAt, lang) : "";
  const topicBody = topic ? extraTopicText(topic.title, topic.description, topic.question) : "";

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setReady(boards.length > 0 || topics.length > 0);
      return;
    }
    let cancelled = false;
    setReady(false);
    fetch(`/api/community/boards/${selected.id}`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.board) setDetail(data as Detail);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id]);

  function choose(next: MenuId) {
    setMenu(next);
    setDetail(null);
    setMenuOpen(false);
    setMessage("");
    const url = new URL(window.location.href);
    url.searchParams.set("board", next);
    window.history.replaceState(null, "", url.toString());
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setMessage("");
    const res = await fetch(`/api/community/boards/${selected.id}/posts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, imageUrls: images }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(String(data.error || (ko ? "글을 저장하지 못했습니다." : "The post was not saved.")));
      return;
    }
    setTitle("");
    setContent("");
    setImages([]);
    const next = await fetch(`/api/community/boards/${selected.id}`, { credentials: "include" }).then((item) => item.json());
    if (next.board) setDetail(next as Detail);
  }

  const items: { id: MenuId; label: string }[] = [
    { id: "topic", label: copy.topics },
    { id: "general", label: copy.generalBoard },
  ];

  const tree = (
    <nav aria-label={ko ? "게시판" : "Boards"} style={{ borderRight: `1px solid ${colors.border}` }}>
      <div style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: colors.textMuted, padding: "8px 12px 12px" }}>
        {ko ? "게시판" : "Boards"}
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => choose(item.id)}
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
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );

  const canWrite = Boolean(detail?.board.canWrite && detail.board.boardType !== "GROUP");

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
        <div className="board-layout" style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 28, marginTop: 24, alignItems: "start" }}>
          <aside className={menuOpen ? "board-tree open" : "board-tree"}>{tree}</aside>
          <section>
            {menu === "topic" && (
              <header>
                <div style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: colors.accent }}>{copy.currentTopic}</div>
                {period && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "8px 0 0" }}>{period}</p>}
                {topic ? (
                  <>
                    <h2 style={{ fontFamily: F, fontSize: 24, fontWeight: 500, letterSpacing: "-0.03em", margin: "12px 0 0" }}>{topic.title}</h2>
                    {topicBody && <p style={{ fontFamily: F, fontSize: 14, lineHeight: 1.7 }}>{topicBody}</p>}
                  </>
                ) : (
                  <p style={{ fontFamily: F, fontSize: 15, lineHeight: 1.6 }}>{copy.emptyTopics}</p>
                )}
              </header>
            )}
            {menu === "general" && (
              <h2 style={{ fontFamily: F, fontSize: 24, fontWeight: 500, letterSpacing: "-0.03em", margin: 0 }}>{copy.generalBoard}</h2>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", marginTop: 22 }}>
              <h3 style={{ fontFamily: F, fontSize: 16, fontWeight: 500, margin: 0 }}>{copy.postsHeading}</h3>
              {canWrite && <a href="#write" style={{ fontFamily: F, fontSize: 14, color: colors.textPrimary }}>{copy.write}</a>}
            </div>
            {ready && detail && detail.posts.length > 0 ? (
              <div style={{ marginTop: 8 }}>
                {detail.posts.map((post) => (
                  <Link key={post.id} href={`/community/posts/${post.id}`} style={{ display: "block", textDecoration: "none", color: "inherit", borderTop: `1px solid ${colors.border}`, padding: "14px 0" }}>
                    <div style={{ fontFamily: F, fontSize: 18, fontWeight: 500, letterSpacing: "-0.02em" }}>{post.title}</div>
                    <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{post.authorName} · {ko ? `댓글 ${post.commentCount}` : `${post.commentCount} comments`} · {timeAgo(post.createdAt, lang)}</div>
                  </Link>
                ))}
              </div>
            ) : ready ? (
              <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyPosts}</p>
            ) : null}
            {detail && canWrite && (
              <form id="write" onSubmit={publish} style={{ marginTop: 28, display: "grid", gap: 10 }}>
                <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ko ? "제목을 입력하세요." : "Title"} style={fieldStyle} />
                <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={ko ? "내용을 입력하세요." : "Post"} rows={5} style={fieldStyle} />
                <PostImagePicker images={images} onChange={setImages} lang={lang} />
                <button type="submit" style={{ ...buttonStyle, justifySelf: "start" }}>{copy.write}</button>
              </form>
            )}
            {detail && !canWrite && (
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
        @media (max-width: 800px) {
          .board-layout { grid-template-columns: 1fr !important; }
          .board-menu-toggle { display: inline-flex; }
          .board-tree { display: none; }
          .board-tree.open { display: block; border: 1px solid ${colors.border}; margin-bottom: 16px; }
        }
      `}</style>
    </div>
  );
}
