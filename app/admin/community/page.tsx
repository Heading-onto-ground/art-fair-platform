"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdminTopBar from "@/app/components/AdminTopBar";
import { F, S } from "@/lib/design";

type BoardKey = "all" | "topic" | "reading" | "general";

type Topic = {
  id: string;
  title: string;
  description: string;
  question: string;
  coverImage: string | null;
  bookAuthor: string | null;
  participationNote: string | null;
  status: string;
  room?: string;
  visibility: string;
  startsAt: string;
  discussionEndsAt: string | null;
};

type Comment = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
};

type Post = {
  id: string;
  title: string;
  content: string;
  authorName: string;
  authorId: string;
  boardNumber: number | null;
  hidden: boolean;
  createdAt: string;
  commentCount: number;
  room: string;
  boardName: string;
  topicTitle: string | null;
  topicId: string | null;
  comments: Comment[];
};

type Report = {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  detail: string | null;
  status: string;
};

const BOARDS: { key: BoardKey; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "topic", label: "rebepoq 주제" },
  { key: "reading", label: "예술 독서 모임" },
  { key: "general", label: "자유게시판" },
];

const ACTIVE = new Set(["OPEN", "DISCUSSION", "CREATION", "SUBMISSION"]);

const emptyForm = {
  title: "",
  bookAuthor: "",
  description: "",
  participationNote: "",
  coverImage: "",
  startsAt: "",
  discussionEndsAt: "",
  status: "OPEN",
  visibility: "PUBLIC",
  makeCurrent: true,
};

function localInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function readBoard(value: string | null): BoardKey {
  return value === "topic" || value === "reading" || value === "general" ? value : "all";
}

async function readCover(file: File): Promise<string> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("cover"));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("cover"));
    element.src = data;
  });
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return data;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function AdminCommunityPage() {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [board, setBoard] = useState<BoardKey>("all");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);
  const commentLocks = useRef<Record<string, boolean>>({});
  const commentKeys = useRef<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setBoard(readBoard(new URLSearchParams(window.location.search).get("board")));
    fetch("/api/admin/me", { cache: "no-store", credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.authenticated) setAuthenticated(true);
        else {
          setAuthenticated(false);
          router.replace("/admin/login");
        }
      })
      .catch(() => {
        setAuthenticated(false);
        router.replace("/admin/login");
      });
  }, [router]);

  async function load(nextBoard = board, topicId = selectedTopicId) {
    setLoading(true);
    const postUrl = `/api/admin/community/posts?board=${nextBoard}${topicId ? `&topicId=${encodeURIComponent(topicId)}` : ""}`;
    const [topicRes, postRes, reportRes] = await Promise.all([
      fetch("/api/admin/community/topics", { credentials: "include" }),
      fetch(postUrl, { credentials: "include" }),
      fetch("/api/admin/community/reports", { credentials: "include" }),
    ]);
    if (topicRes.status === 401) {
      router.replace("/admin/login");
      return;
    }
    const topicData = await topicRes.json().catch(() => ({}));
    const postData = await postRes.json().catch(() => ({}));
    const reportData = await reportRes.json().catch(() => ({}));
    setTopics(Array.isArray(topicData.topics) ? topicData.topics : []);
    setPosts(Array.isArray(postData.posts) ? postData.posts : []);
    setReports(Array.isArray(reportData.reports) ? reportData.reports : []);
    setLoading(false);
  }

  useEffect(() => {
    if (!authenticated) return;
    load().catch(() => setMsg("불러오지 못했습니다."));
  }, [authenticated, board, selectedTopicId]);

  function chooseBoard(next: BoardKey) {
    setBoard(next);
    setSelectedTopicId("");
    setEditingId(null);
    setForm({ ...emptyForm, status: next === "topic" ? "OPEN" : "OPEN" });
    const url = next === "all" ? "/admin/community" : `/admin/community?board=${next}`;
    window.history.replaceState(null, "", url);
  }

  const roomTopics = topics.filter((topic) => (board === "reading" ? topic.room === "reading" : topic.room !== "reading"));
  const current = roomTopics
    .filter((topic) => ACTIVE.has(topic.status))
    .sort((left, right) => new Date(right.startsAt).getTime() - new Date(left.startsAt).getTime())[0] ?? null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (board !== "topic" && board !== "reading") return;
    setMsg(null);
    const payload = {
      ...form,
      room: board,
      description: form.description || form.title,
      question: form.title,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : "",
      discussionEndsAt: form.discussionEndsAt ? new Date(form.discussionEndsAt).toISOString() : "",
      makeCurrent: form.makeCurrent && form.status !== "DRAFT",
    };
    const res = await fetch(editingId ? `/api/admin/community/topics/${editingId}` : "/api/admin/community/topics", {
      method: editingId ? "PATCH" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(data.error || "저장하지 못했습니다.");
      return;
    }
    setMsg(board === "reading" ? "책이 저장되었습니다. 회원 화면에 반영됩니다." : "주제가 저장되었습니다. 회원 화면에 반영됩니다.");
    setForm(emptyForm);
    setEditingId(null);
    await load();
  }

  function edit(topic: Topic) {
    setEditingId(topic.id);
    setSelectedTopicId(topic.id);
    setForm({
      title: topic.title,
      bookAuthor: topic.bookAuthor || "",
      description: topic.description === topic.title ? "" : topic.description,
      participationNote: topic.participationNote || "",
      coverImage: topic.coverImage || "",
      startsAt: localInput(topic.startsAt),
      discussionEndsAt: localInput(topic.discussionEndsAt),
      status: topic.status === "DRAFT" ? "DRAFT" : ACTIVE.has(topic.status) ? "OPEN" : "ARCHIVED",
      visibility: topic.visibility || "PUBLIC",
      makeCurrent: current?.id === topic.id,
    });
  }

  async function makeCurrent(id: string) {
    setMsg(null);
    const res = await fetch(`/api/admin/community/topics/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ makeCurrent: true }),
    });
    const data = await res.json().catch(() => ({}));
    setMsg(res.ok ? "회원 화면의 현재 항목으로 지정했습니다. 이전 글은 기록으로 남습니다." : data.error || "지정하지 못했습니다.");
    if (res.ok) await load();
  }

  async function remove(topic: Topic) {
    const ok = window.confirm(`「${topic.title}」을 목록에서 내릴까요? 게시글은 삭제되지 않고 기록으로 남습니다.`);
    if (!ok) return;
    const res = await fetch(`/api/admin/community/topics/${topic.id}`, { method: "DELETE", credentials: "include" });
    const data = await res.json().catch(() => ({}));
    setMsg(res.ok ? (data.deleted ? "삭제했습니다." : "게시글을 유지한 채 기록으로 내렸습니다.") : data.error || "처리하지 못했습니다.");
    if (res.ok) {
      if (editingId === topic.id) {
        setEditingId(null);
        setForm(emptyForm);
      }
      await load();
    }
  }

  async function handleComment(postId: string) {
    if (commentLocks.current[postId]) return;
    const content = commentInputs[postId]?.trim();
    if (!content) return;
    commentLocks.current[postId] = true;
    if (!commentKeys.current[postId]) commentKeys.current[postId] = crypto.randomUUID();
    setSubmitting(postId);
    try {
      const res = await fetch("/api/admin/community", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, content, idempotencyKey: commentKeys.current[postId] }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        commentKeys.current[postId] = crypto.randomUUID();
        setMsg("같은 요청 키로 다른 내용이 이미 저장되어 있습니다. 기존 댓글은 바꾸지 않았습니다.");
        return;
      }
      if (!res.ok || !data.comment) {
        setMsg("댓글을 등록하지 못했습니다. 내용은 그대로 두었습니다. 다시 시도해 주세요.");
        return;
      }
      setPosts((current) => current.map((item) => {
        if (item.id !== postId) return item;
        if (item.comments.some((comment) => comment.id === data.comment.id)) return item;
        return {
          ...item,
          commentCount: item.commentCount + 1,
          comments: [...item.comments, data.comment],
        };
      }));
      setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
      delete commentKeys.current[postId];
      setMsg("관리자 댓글을 등록했습니다.");
    } finally {
      commentLocks.current[postId] = false;
      setSubmitting(null);
    }
  }

  async function moderate(action: "delete-comment" | "delete-post", id: string) {
    const ok = window.confirm(action === "delete-post" ? "이 게시글을 삭제할까요?" : "이 댓글을 삭제할까요?");
    if (!ok) return;
    const res = await fetch("/api/admin/community/moderation", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "delete-post" ? { action, postId: id } : { action, commentId: id }),
    });
    const data = await res.json().catch(() => ({}));
    setMsg(res.ok ? "삭제했습니다." : data.error || "삭제하지 못했습니다.");
    if (res.ok) await load();
  }

  async function review(id: string, status: string) {
    await fetch("/api/admin/community/reports", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load();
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

  return (
    <>
      <AdminTopBar />
      <main className="admin-community" style={{ maxWidth: 860, margin: "0 auto", padding: "32px 16px 88px" }}>
        <span style={{ fontFamily: F, fontSize: 10, letterSpacing: "0.2em", textTransform: "uppercase", color: "#8B7355" }}>Admin</span>
        <h1 style={{ fontFamily: S, fontSize: "clamp(32px, 5vw, 40px)", fontWeight: 400, margin: "6px 0 0" }}>커뮤니티 관리</h1>
        <p style={{ fontFamily: F, fontSize: 13, color: "#8A8580", lineHeight: 1.6 }}>
          회원 화면과 같은 게시판입니다. 주제와 책은 여기서 등록하면 회원 커뮤니티에 표시됩니다.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "22px 0" }}>
          {BOARDS.map((item) => (
            <button key={item.key} type="button" onClick={() => chooseBoard(item.key)} style={tabStyle(board === item.key)}>
              {item.label}
            </button>
          ))}
        </div>
        {msg && <p style={{ fontFamily: F, fontSize: 13, color: "#3A6A3A" }}>{msg}</p>}

        {(board === "topic" || board === "reading") && (
          <form onSubmit={save} style={{ display: "grid", gap: 10 }}>
            <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400, margin: "8px 0" }}>
              {board === "reading" ? (editingId ? "책 수정" : "책 등록") : (editingId ? "주제 수정" : "주제 등록")}
            </h2>
            <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder={board === "reading" ? "책 제목" : "주제"} required style={inputStyle} />
            {board === "reading" && (
              <>
                <input value={form.bookAuthor} onChange={(event) => setForm({ ...form, bookAuthor: event.target.value })} placeholder="저자" style={inputStyle} />
                <label style={labelStyle}>
                  표지 이미지
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    try {
                      const coverImage = await readCover(file);
                      setForm((currentForm) => ({ ...currentForm, coverImage }));
                    } catch {
                      setMsg("표지를 읽지 못했습니다.");
                    }
                  }} style={inputStyle} />
                </label>
                {form.coverImage && (
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <img src={form.coverImage} alt="" style={{ width: 72, height: 100, objectFit: "cover" }} />
                    <button type="button" onClick={() => setForm({ ...form, coverImage: "" })} style={quietButton}>표지 지우기</button>
                  </div>
                )}
              </>
            )}
            <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder={board === "reading" ? "책 소개" : "주제 설명"} style={{ ...inputStyle, minHeight: 90 }} />
            {board === "reading" && (
              <textarea value={form.participationNote} onChange={(event) => setForm({ ...form, participationNote: event.target.value })} placeholder="독서 안내" style={{ ...inputStyle, minHeight: 70 }} />
            )}
            <label style={labelStyle}>{board === "reading" ? "독서 시작" : "시작"}<input type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} required style={inputStyle} /></label>
            <label style={labelStyle}>{board === "reading" ? "독서 종료" : "종료"}<input type="datetime-local" value={form.discussionEndsAt} onChange={(event) => setForm({ ...form, discussionEndsAt: event.target.value })} style={inputStyle} /></label>
            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} style={inputStyle} aria-label="상태">
              <option value="OPEN">공개</option>
              <option value="DRAFT">초안</option>
              <option value="ARCHIVED">기록</option>
            </select>
            <label style={{ fontFamily: F, fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={form.makeCurrent} onChange={(event) => setForm({ ...form, makeCurrent: event.target.checked })} />
              {board === "reading" ? "이번 책으로 지정" : "현재 주제로 지정"}
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button type="submit" style={buttonStyle}>{editingId ? "수정" : board === "reading" ? "책 올리기" : "주제 만들기"}</button>
              {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }} style={quietButton}>새로 작성</button>}
            </div>
          </form>
        )}

        {(board === "topic" || board === "reading") && (
          <section style={{ marginTop: 28, display: "grid", gap: 10 }}>
            <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>{board === "reading" ? "독서 기록" : "주제 목록"}</h2>
            {roomTopics.length === 0 && <p style={{ fontFamily: F, fontSize: 13, color: "#8A8580" }}>아직 없습니다.</p>}
            {roomTopics.map((topic) => (
              <article key={topic.id} style={{ border: "1px solid #E8E3DB", background: "#fff", padding: 12 }}>
                <div style={{ fontFamily: F, fontSize: 12, color: "#888" }}>
                  {current?.id === topic.id ? (board === "reading" ? "이번 책" : "현재 주제") : topic.status === "ARCHIVED" || !ACTIVE.has(topic.status) ? "이전 기록" : "공개"}
                  {topic.bookAuthor ? ` · ${topic.bookAuthor}` : ""}
                </div>
                <strong style={{ fontFamily: S, fontSize: 22, fontWeight: 400 }}>{topic.title}</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                  <button type="button" onClick={() => edit(topic)} style={quietButton}>수정</button>
                  <button type="button" onClick={() => { setSelectedTopicId(topic.id); }} style={quietButton}>글 보기</button>
                  {current?.id !== topic.id && <button type="button" onClick={() => makeCurrent(topic.id)} style={quietButton}>{board === "reading" ? "이번 책으로" : "현재 주제로"}</button>}
                  <button type="button" onClick={() => remove(topic)} style={dangerButton}>삭제</button>
                </div>
              </article>
            ))}
          </section>
        )}

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>게시글</h2>
          {loading ? <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>불러오는 중...</p> : posts.length === 0 ? (
            <p style={{ fontFamily: F, fontSize: 13, color: "#B0AAA2" }}>게시글이 없습니다.</p>
          ) : posts.map((post) => (
            <article key={post.id} style={{ border: "1px solid #E8E3DB", background: "#fff", marginTop: 10 }}>
              <button type="button" onClick={() => setExpandedPost(expandedPost === post.id ? null : post.id)} style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "14px 16px", cursor: "pointer" }}>
                <div style={{ fontFamily: F, fontSize: 11, color: "#8B7355" }}>{post.boardName}{post.topicTitle ? ` · ${post.topicTitle}` : ""}{post.hidden ? " · 숨김" : ""}</div>
                <div style={{ fontFamily: F, fontSize: 14, marginTop: 4 }}>{post.boardNumber ? `${post.boardNumber}. ` : ""}{post.title}</div>
                <div style={{ fontFamily: F, fontSize: 12, color: "#8A8580", marginTop: 4 }}>{post.authorName} · {timeAgo(post.createdAt)} · 댓글 {post.commentCount}</div>
              </button>
              {expandedPost === post.id && (
                <div style={{ borderTop: "1px solid #F0EDE8", padding: "14px 16px" }}>
                  <p style={{ fontFamily: F, fontSize: 13, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{post.content}</p>
                  {post.comments.map((comment) => (
                    <div key={comment.id} style={{ padding: "8px 0", borderTop: "1px solid #F0EDE8" }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <strong style={{ fontFamily: F, fontSize: 12 }}>{comment.authorName}</strong>
                        <span style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2" }}>{timeAgo(comment.createdAt)}</span>
                        <button type="button" onClick={() => moderate("delete-comment", comment.id)} style={{ ...dangerButton, marginLeft: "auto" }}>댓글 삭제</button>
                      </div>
                      <p style={{ fontFamily: F, fontSize: 13, margin: "4px 0 0" }}>{comment.content}</p>
                    </div>
                  ))}
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    <input value={commentInputs[post.id] || ""} onChange={(event) => setCommentInputs((prev) => ({ ...prev, [post.id]: event.target.value }))} placeholder="관리자 댓글" style={{ ...inputStyle, flex: "1 1 180px" }} />
                    <button type="button" onClick={() => handleComment(post.id)} disabled={submitting === post.id} style={buttonStyle}>{submitting === post.id ? "등록 중..." : "댓글 등록"}</button>
                    <button type="button" onClick={() => moderate("delete-post", post.id)} style={dangerButton}>글 삭제</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </section>

        {(board === "general" || board === "all") && (
          <section style={{ marginTop: 28 }}>
            <h2 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>신고</h2>
            {reports.length === 0 && <p style={{ fontFamily: F, fontSize: 13, color: "#8A8580" }}>열린 신고가 없습니다.</p>}
            {reports.map((report) => (
              <div key={report.id} style={{ borderTop: "1px solid #E8E3DB", padding: "10px 0", fontFamily: F, fontSize: 13 }}>
                <div>{report.status} · {report.targetType} · {report.reason}</div>
                {report.detail && <div>{report.detail}</div>}
                <button type="button" onClick={() => review(report.id, "ACTIONED")} style={quietButton}>숨김</button>
                <button type="button" onClick={() => review(report.id, "DISMISSED")} style={quietButton}>기각</button>
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}

function tabStyle(active: boolean): React.CSSProperties {
  return {
    minHeight: 40,
    padding: "8px 14px",
    border: "1px solid " + (active ? "#1A1A1A" : "#E8E3DB"),
    background: active ? "#1A1A1A" : "transparent",
    color: active ? "#FDFBF7" : "#1A1A1A",
    fontFamily: F,
    fontSize: 13,
    cursor: "pointer",
    textTransform: "none",
  };
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid #E8E3DB",
  padding: "12px 14px",
  fontFamily: F,
  fontSize: 14,
  background: "#fff",
};

const labelStyle: React.CSSProperties = { display: "grid", gap: 4, fontFamily: F, fontSize: 12 };
const buttonStyle: React.CSSProperties = { minHeight: 42, padding: "0 16px", background: "#1A1A1A", color: "#FDFBF7", border: "none", fontFamily: F, cursor: "pointer", textTransform: "none" };
const quietButton: React.CSSProperties = { ...buttonStyle, background: "#fff", color: "#1A1A1A", border: "1px solid #E8E3DB" };
const dangerButton: React.CSSProperties = { ...quietButton, color: "#9A3B3B", borderColor: "#E7C7C7" };
