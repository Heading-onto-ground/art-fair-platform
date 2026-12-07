"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import TopBar from "@/app/components/TopBar";
import ArtistBottomNav from "@/app/components/ArtistBottomNav";
import { useLanguage } from "@/lib/useLanguage";
import { colors, F } from "@/lib/design";
import { buttonStyle, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";
import PostImagePicker from "@/app/components/community/PostImagePicker";

type Board = {
  id: string;
  parentId: string | null;
  name: string;
  description: string;
  boardType: string;
  visibility: string;
  status: string;
  topicSlug: string | null;
};

type Detail = {
  board: Board & { canWrite: boolean };
  posts: { id: string; title: string; authorName: string; createdAt: string; commentCount: number }[];
  works: { id: string; title: string | null; imageUrl: string; artistName: string }[];
};

export default function BoardShell() {
  const { lang } = useLanguage();
  const params = useSearchParams();
  const requested = params.get("board");
  const [boards, setBoards] = useState<Board[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(requested);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const ko = lang === "ko";

  useEffect(() => {
    fetch("/api/community/boards", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data.boards) ? data.boards as Board[] : [];
        setBoards(list);
        const first = list.find((board) => board.boardType !== "GROUP") ?? list[0];
        setSelectedId((current) => current && list.some((board) => board.id === current) ? current : first?.id ?? null);
        setOpen(Object.fromEntries(list.filter((board) => board.boardType === "GROUP").map((board) => [board.id, true])));
      })
      .catch(() => setMessage(ko ? "게시판을 불러오지 못했습니다." : "Boards could not be loaded."));
  }, [ko]);

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/community/boards/${selectedId}`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => { if (data.board) setDetail(data as Detail); })
      .catch(() => setDetail(null));
  }, [selectedId]);

  const childrenOf = useMemo(() => {
    const map = new Map<string | null, Board[]>();
    for (const board of boards) {
      const key = board.parentId;
      map.set(key, [...(map.get(key) ?? []), board]);
    }
    return map;
  }, [boards]);

  function choose(id: string) {
    setSelectedId(id);
    setDetail(null);
    setMenuOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set("board", id);
    window.history.replaceState(null, "", url.toString());
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId) return;
    setMessage("");
    const res = await fetch(`/api/community/boards/${selectedId}/posts`, {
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
    const next = await fetch(`/api/community/boards/${selectedId}`, { credentials: "include" }).then((item) => item.json());
    if (next.board) setDetail(next as Detail);
  }

  function renderNodes(parentId: string | null, depth: number): React.ReactNode {
    return (childrenOf.get(parentId) ?? []).map((board) => {
      const childNodes = childrenOf.get(board.id) ?? [];
      const expanded = open[board.id] !== false;
      const selected = board.id === selectedId;
      return (
        <div key={board.id}>
          <button
            type="button"
            onClick={() => {
              if (board.boardType === "GROUP") setOpen((state) => ({ ...state, [board.id]: !expanded }));
              choose(board.id);
            }}
            style={{
              display: "flex",
              width: "100%",
              textAlign: "left",
              border: "none",
              borderLeft: selected ? "2px solid #C83228" : "2px solid transparent",
              background: selected ? "#F4F0E8" : "transparent",
              color: colors.textPrimary,
              fontFamily: F,
              fontSize: 14,
              fontWeight: 400,
              letterSpacing: 0,
              textTransform: "none",
              padding: "10px 12px",
              paddingLeft: 12 + depth * 16,
              cursor: "pointer",
            }}
          >
            <span style={{ width: 16 }}>{childNodes.length > 0 ? (expanded ? "–" : "+") : ""}</span>
            <span>{board.name}</span>
          </button>
          {expanded && childNodes.length > 0 ? renderNodes(board.id, depth + 1) : null}
        </div>
      );
    });
  }

  const tree = (
    <nav aria-label={ko ? "게시판" : "Boards"} style={{ borderRight: `1px solid ${colors.border}` }}>
      <div style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: colors.textMuted, padding: "8px 12px 12px" }}>
        {ko ? "게시판" : "Boards"}
      </div>
      {boards.length === 0 && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, padding: "0 12px" }}>{ko ? "아직 게시판이 없습니다." : "No boards yet."}</p>}
      {renderNodes(null, 0)}
      <p style={{ padding: "16px 12px" }}>
        <Link href="/community/board" style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{ko ? "이전 자유게시판" : "Earlier board"}</Link>
      </p>
    </nav>
  );

  return (
    <div className="community-page" style={{ minHeight: "100vh", background: "transparent", color: colors.textPrimary }}>
      <TopBar />
      <main className="rob-shell" style={{ padding: "28px 0 96px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-end" }}>
          <div>
            <h1 style={{ fontFamily: F, fontSize: "clamp(28px, 4vw, 36px)", fontWeight: 500, letterSpacing: "-0.03em", margin: 0 }}>{ko ? "커뮤니티" : "Community"}</h1>
            <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted, margin: "8px 0 0" }}>
              {ko ? "로그인하면 열린 게시판에 바로 글을 쓸 수 있습니다." : "Signed-in artists can write on an open board."}
            </p>
          </div>
          <button type="button" className="board-menu-toggle" onClick={() => setMenuOpen((value) => !value)} style={{ ...buttonStyle, whiteSpace: "nowrap", letterSpacing: 0, textTransform: "none", fontSize: 13 }}>
            {ko ? "게시판" : "Boards"}
          </button>
        </div>
        <div className="board-layout" style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 28, marginTop: 24, alignItems: "start" }}>
          <aside className={menuOpen ? "board-tree open" : "board-tree"}>{tree}</aside>
          <section>
            {!detail && <p style={{ fontFamily: F, color: colors.textMuted }}>{ko ? "게시판을 선택하세요." : "Choose a board."}</p>}
            {detail && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                  <h2 style={{ fontFamily: F, fontSize: 24, fontWeight: 500, letterSpacing: "-0.03em", margin: 0 }}>{detail.board.name}</h2>
                  {detail.board.canWrite && detail.board.boardType !== "GROUP" && detail.board.boardType !== "ARTWORK" && (
                    <a href="#write" style={{ fontFamily: F, fontSize: 14, color: colors.textPrimary }}>{ko ? "글쓰기" : "Write"}</a>
                  )}
                </div>
                {detail.board.description && <p style={{ fontFamily: F, fontSize: 14, lineHeight: 1.6 }}>{detail.board.description}</p>}
                {detail.board.status === "ARCHIVED" && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted }}>{ko ? "아카이브된 게시판입니다." : "This board is archived."}</p>}
                {detail.board.boardType === "GROUP" && (
                  <div style={{ marginTop: 16 }}>
                    {(childrenOf.get(detail.board.id) ?? []).map((child) => (
                      <button key={child.id} type="button" onClick={() => choose(child.id)} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: `1px solid ${colors.border}`, padding: "14px 0", fontFamily: F, fontSize: 18, fontWeight: 500, letterSpacing: "-0.02em", textTransform: "none", cursor: "pointer" }}>
                        {child.name}
                      </button>
                    ))}
                  </div>
                )}
                {detail.posts.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    {detail.posts.map((post) => (
                      <Link key={post.id} href={`/community/posts/${post.id}`} style={{ display: "block", textDecoration: "none", color: "inherit", borderTop: `1px solid ${colors.border}`, padding: "14px 0" }}>
                        <div style={{ fontFamily: F, fontSize: 18, fontWeight: 500, letterSpacing: "-0.02em" }}>{post.title}</div>
                        <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{post.authorName} · {ko ? `댓글 ${post.commentCount}` : `${post.commentCount} comments`} · {timeAgo(post.createdAt, lang)}</div>
                      </Link>
                    ))}
                  </div>
                )}
                {detail.works.length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12, marginTop: 18 }}>
                    {detail.works.map((work) => (
                      <article key={work.id}>
                        <img src={work.imageUrl} alt={work.title || work.artistName} style={{ width: "100%", height: "auto", background: colors.bgSecondary }} />
                        <div style={{ fontFamily: F, fontSize: 13, marginTop: 6 }}>{work.title}</div>
                        <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{work.artistName}</div>
                      </article>
                    ))}
                  </div>
                )}
                {detail.board.topicSlug && detail.board.boardType === "ARTWORK" && (
                  <p style={{ marginTop: 16 }}>
                    <Link href={`/community/topics/${detail.board.topicSlug}`} style={{ fontFamily: F, color: colors.textPrimary }}>{ko ? "작품 제출" : "Submit a work"}</Link>
                  </p>
                )}
                {detail.board.canWrite && detail.board.boardType !== "GROUP" && detail.board.boardType !== "ARTWORK" && (
                  <form id="write" onSubmit={publish} style={{ marginTop: 28, display: "grid", gap: 10 }}>
                    <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ko ? "제목을 입력하세요." : "Title"} style={fieldStyle} />
                    <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={ko ? "내용을 입력하세요." : "Post"} rows={5} style={fieldStyle} />
                    <PostImagePicker images={images} onChange={setImages} lang={lang} />
                    <button type="submit" style={{ ...buttonStyle, justifySelf: "start" }}>{ko ? "글쓰기" : "Write"}</button>
                  </form>
                )}
                {message && <p style={{ fontFamily: F, color: colors.error }}>{message}</p>}
              </>
            )}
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
