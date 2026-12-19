"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";

type Board = {
  id: string;
  name: string;
  status: string;
  visibility: string;
};

type Comment = {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  content: string;
  hidden: boolean;
  createdAt: string;
};

type Post = {
  id: string;
  boardId: string | null;
  boardName: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  commentCount: number;
  hidden: boolean;
  createdAt: string;
  comments: Comment[];
};

export default function AdminCommunityPage() {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [boardId, setBoardId] = useState("all");
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store", credentials: "include" });
        const data = await res.json();
        if (data?.authenticated) {
          setAuthenticated(true);
        } else {
          setAuthenticated(false);
          router.replace("/admin/login");
        }
      } catch {
        setAuthenticated(false);
        router.replace("/admin/login");
      }
    })();
  }, [router]);

  async function fetchDesk(nextBoardId = boardId) {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/community/posts?boardId=${encodeURIComponent(nextBoardId)}`, {
        credentials: "include",
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const data = await res.json().catch(() => ({}));
      setBoards(Array.isArray(data.boards) ? data.boards : []);
      setPosts(Array.isArray(data.posts) ? data.posts : []);
    } catch {
      setBoards([]);
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authenticated) return;
    fetchDesk(boardId).catch(() => setMsg("불러오지 못했습니다."));
    // fetchDesk is recreated each render; boardId/authenticated are the intended triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, boardId]);

  async function handleComment(postId: string) {
    const content = commentInputs[postId]?.trim();
    if (!content) return;
    setSubmitting(postId);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ postId, content }),
      });
      const data = await res.json();
      if (data.ok) {
        setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
        setMsg("댓글이 등록되었습니다.");
        await fetchDesk(boardId);
      } else {
        setMsg("등록 실패: " + (data.error || "오류"));
      }
    } catch {
      setMsg("등록 실패");
    } finally {
      setSubmitting(null);
    }
  }

  async function moderate(action: string, payload: Record<string, string>) {
    setMsg(null);
    const res = await fetch("/api/admin/community/moderation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(data.error || "처리하지 못했습니다.");
      return false;
    }
    await fetchDesk(boardId);
    return true;
  }

  async function handleDeleteComment(commentId: string) {
    if (!window.confirm("이 댓글을 삭제하시겠습니까?")) return;
    const ok = await moderate("delete-comment", { commentId });
    if (ok) setMsg("댓글이 삭제되었습니다.");
  }

  async function handleHidePost(post: Post) {
    const action = post.hidden ? "unhide-post" : "hide-post";
    const ok = await moderate(action, { postId: post.id });
    if (ok) setMsg(post.hidden ? "게시글을 복구했습니다." : "게시글을 숨겼습니다.");
  }

  async function handleDeletePost(postId: string) {
    if (!window.confirm("이 게시글을 삭제하시겠습니까? 댓글도 함께 삭제됩니다.")) return;
    const ok = await moderate("delete-post", { postId });
    if (ok) setMsg("게시글이 삭제되었습니다.");
  }

  function timeAgo(value: string) {
    const diff = Math.floor((Date.now() - new Date(value).getTime()) / 1000);
    if (!Number.isFinite(diff) || diff < 0) return "";
    if (diff < 60) return `${diff}초 전`;
    if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
    return `${Math.floor(diff / 86400)}일 전`;
  }

  if (authenticated === null) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#FDFBF7" }}>
        <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>인증 중...</p>
      </main>
    );
  }
  if (!authenticated) return null;

  const selectedBoard = boards.find((board) => board.id === boardId);

  return (
    <>
      <AdminTopBar />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "32px 16px 88px" }}>
        <div style={{ marginBottom: 28 }}>
          <span style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", color: "#8B7355" }}>
            Admin
          </span>
          <h1 style={{ fontFamily: S, fontSize: "clamp(28px, 6vw, 36px)", fontWeight: 300, color: "#1A1A1A", marginTop: 6 }}>
            커뮤니티 관리
          </h1>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginTop: 6, lineHeight: 1.6 }}>
            회원 커뮤니티와 같은 게시판에서 게시글과 댓글을 관리합니다.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
            <a href="/admin/community/topics" style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>주제 관리</a>
            <a href="/admin/community/boards" style={{ fontFamily: F, fontSize: 12, color: "#8B7355" }}>게시판 관리</a>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
          <button type="button" onClick={() => setBoardId("all")} style={tabStyle(boardId === "all")}>
            전체
          </button>
          {boards.map((board) => (
            <button key={board.id} type="button" onClick={() => setBoardId(board.id)} style={tabStyle(boardId === board.id)}>
              {board.name}
              {board.status !== "ACTIVE" ? ` · ${board.status}` : ""}
            </button>
          ))}
        </div>

        {selectedBoard && (
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginBottom: 16 }}>
            {selectedBoard.name} · {selectedBoard.visibility} · {selectedBoard.status}
          </p>
        )}

        {msg && (
          <div style={{ padding: "10px 16px", background: "#F0F7F0", border: "1px solid #C0DCC0", fontFamily: F, fontSize: 12, color: "#3A6A3A", marginBottom: 16 }}>
            {msg}
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: F, fontSize: 12, color: "#B0AAA2" }}>불러오는 중...</p>
        ) : posts.length === 0 ? (
          <p style={{ fontFamily: F, fontSize: 12, color: "#B0AAA2" }}>게시글이 없습니다.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {posts.map((post) => {
              const isExpanded = expandedPost === post.id;
              return (
                <div key={post.id} style={{ border: "1px solid #E8E3DB", background: "#FFFFFF" }}>
                  <button
                    type="button"
                    onClick={() => setExpandedPost(isExpanded ? null : post.id)}
                    style={{ width: "100%", padding: "16px 20px", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "flex-start", background: "transparent", border: "none", textAlign: "left" }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                        <span style={{ fontFamily: F, fontSize: 10, color: "#8B7355", background: "#F7F4F0", padding: "2px 8px" }}>{post.boardName}</span>
                        <span style={{ fontFamily: F, fontSize: 11, color: "#8A8580", fontWeight: 500 }}>{post.authorName}</span>
                        <span style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2" }}>· {timeAgo(post.createdAt)}</span>
                        {post.hidden && <span style={{ fontFamily: F, fontSize: 10, color: "#9A3B3B" }}>숨김</span>}
                      </div>
                      <div style={{ fontFamily: F, fontSize: 14, color: "#1A1A1A", fontWeight: 500 }}>{post.title}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: 16, flexShrink: 0 }}>
                      <span style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2" }}>댓글 {post.commentCount}</span>
                      <span style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2" }}>{isExpanded ? "▲" : "▼"}</span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div style={{ borderTop: "1px solid #F0EDE8", padding: "16px 20px" }}>
                      <p style={{ fontFamily: F, fontSize: 12, color: "#4A4A4A", lineHeight: 1.7, marginBottom: 16, whiteSpace: "pre-wrap" }}>{post.content}</p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                        <button type="button" onClick={() => handleHidePost(post)} style={quietButton}>
                          {post.hidden ? "복구" : "숨김"}
                        </button>
                        <button type="button" onClick={() => handleDeletePost(post.id)} style={dangerButton}>
                          글 삭제
                        </button>
                      </div>

                      {post.comments.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
                          {post.comments.map((comment) => (
                            <div key={comment.id} style={{ padding: "10px 14px", background: "#FDFBF7", border: "1px solid #F0EDE8" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                                <span style={{ fontFamily: F, fontSize: 11, fontWeight: 600, color: comment.authorId === "admin" ? "#8B7355" : "#1A1A1A" }}>
                                  {comment.authorName}
                                  {comment.authorId === "admin" && <span style={{ marginLeft: 4, fontSize: 9, color: "#8B7355", background: "#F7F4F0", padding: "1px 5px" }}>관리자</span>}
                                </span>
                                <span style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2" }}>· {timeAgo(comment.createdAt)}</span>
                                {comment.hidden && <span style={{ fontFamily: F, fontSize: 10, color: "#9A3B3B" }}>숨김</span>}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment.id)}
                                  style={{ marginLeft: "auto", background: "none", border: "none", fontFamily: F, fontSize: 10, color: "#C44444", cursor: "pointer", padding: 0 }}
                                >
                                  삭제
                                </button>
                              </div>
                              <p style={{ fontFamily: F, fontSize: 12, color: "#4A4A4A", margin: 0 }}>{comment.content}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 8, alignItems: "center", borderTop: "1px dashed #E8E3DB", paddingTop: 14, flexWrap: "wrap" }}>
                        <span style={{ fontFamily: F, fontSize: 10, color: "#8B7355", whiteSpace: "nowrap", background: "#F7F4F0", padding: "4px 10px" }}>관리자</span>
                        <input
                          type="text"
                          placeholder="댓글 입력..."
                          value={commentInputs[post.id] || ""}
                          onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === "Enter") handleComment(post.id); }}
                          style={{ flex: "1 1 180px", padding: "9px 12px", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 12, outline: "none", background: "#FDFBF7" }}
                        />
                        <button
                          type="button"
                          onClick={() => handleComment(post.id)}
                          disabled={submitting === post.id || !commentInputs[post.id]?.trim()}
                          style={{
                            padding: "9px 18px",
                            border: "none",
                            background: submitting === post.id ? "#8A8580" : "#1A1A1A",
                            color: "#FDFBF7",
                            fontFamily: F, fontSize: 10, fontWeight: 500,
                            letterSpacing: "0.08em", textTransform: "uppercase",
                            cursor: submitting === post.id ? "wait" : "pointer",
                            opacity: !commentInputs[post.id]?.trim() ? 0.4 : 1,
                          }}
                        >
                          {submitting === post.id ? "..." : "등록"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

function tabStyle(active: boolean): React.CSSProperties {
  return {
    minHeight: 40,
    padding: "7px 16px",
    border: "1px solid " + (active ? "#1A1A1A" : "#E8E3DB"),
    background: active ? "#1A1A1A" : "transparent",
    color: active ? "#FDFBF7" : "#8A8580",
    fontFamily: F,
    fontSize: 11,
    cursor: "pointer",
  };
}

const quietButton: React.CSSProperties = {
  minHeight: 36,
  padding: "0 12px",
  background: "#fff",
  color: "#1A1A1A",
  border: "1px solid #E8E3DB",
  fontFamily: F,
  fontSize: 12,
  cursor: "pointer",
};
const dangerButton: React.CSSProperties = { ...quietButton, color: "#9A3B3B", borderColor: "#E7C7C7" };
