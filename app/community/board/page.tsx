"use client";

import { type ChangeEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/useLanguage";
import { t } from "@/lib/translate";
import TopBar from "@/app/components/TopBar";
import { PostSkeleton } from "@/app/components/Skeleton";
import { useFetch } from "@/lib/useFetch";
import { F, S } from "@/lib/design";
import PostImageGallery from "@/app/components/community/PostImageGallery";
import PostImagePicker from "@/app/components/community/PostImagePicker";

type Post = {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery";
  category: string;
  title: string;
  content: string;
  imageUrl?: string;
  imageUrls?: string[];
  likeCount: number;
  liked: boolean;
  commentCount: number;
  comments: Comment[];
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
};

type Comment = {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: "artist" | "gallery";
  content: string;
  createdAt: number;
};

type Session = { userId: string; role: string; email?: string };

type MagazineReport = {
  title: string;
  generatedAt: string;
  todayTopic: string;
  goodOpinions: string[];
  keyTakeaways: string[];
};

const CATEGORIES = [
  { key: "all", emoji: "" },
  { key: "find_collab", emoji: "🎭" },
  { key: "art_chat", emoji: "🎨" },
  { key: "meetup", emoji: "📍" },
];

export default function CommunityPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const initialCat = searchParams.get("cat") || "all";
  const [activeCategory, setActiveCategory] = useState(initialCat);

  const postsUrl = activeCategory === "all" ? "/api/community/posts" : `/api/community/posts?category=${activeCategory}`;
  const { data: postsData, isLoading: postsLoading, mutate: mutatePosts } = useFetch<{ posts: Post[] }>(postsUrl);
  const posts = postsData?.posts ?? [];
  const loading = postsLoading;

  // New post form
  const [showNewPost, setShowNewPost] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newImages, setNewImages] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState("find_collab");
  const [posting, setPosting] = useState(false);

  // Expanded post (for comments)
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [likedByMap, setLikedByMap] = useState<Record<string, string[]>>({});
  const [showLikedByPostId, setShowLikedByPostId] = useState<string | null>(null);
  const [magazineTitle, setMagazineTitle] = useState("Community Daily Magazine");
  const [transcriptInput, setTranscriptInput] = useState("");
  const [magazineReport, setMagazineReport] = useState<MagazineReport | null>(null);
  const [magazinePdfBase64, setMagazinePdfBase64] = useState<string>("");
  const [magazineFileName, setMagazineFileName] = useState<string>("community-magazine.pdf");
  const [magazineLoading, setMagazineLoading] = useState(false);
  const [magazineError, setMagazineError] = useState<string | null>(null);
  const [magazineAnalysis, setMagazineAnalysis] = useState<"llm" | "heuristic" | null>(null);

  // Translation state: { [postId]: { title, content, comments: { [commentId]: string }, loading } }
  const [translations, setTranslations] = useState<Record<string, {
    title?: string; content?: string;
    comments?: Record<string, string>;
    loading?: boolean;
  }>>({});

  useEffect(() => {
    setMounted(true);
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => { if (d.session) setSession(d.session); })
      .catch(() => {});
  }, []);

  function applyRejectedArtistsTemplate() {
    const title = lang === "ko"
      ? "증명되지 못한 예술가들: [사례 제목]"
      : "Rejected Artists: [Case Title]";
    const content = lang === "ko"
      ? [
          "작품/활동 링크:",
          "",
          "무엇이 거절되었나:",
          "",
          "그때 감정:",
          "",
          "구조 비판:",
          "개인을 비난하기보다, 문서 중심 시스템이 실제 창작을 놓치고 있다는 점을 이야기해 주세요.",
          "",
          "Can you prove you're an artist?",
        ].join("\n")
      : [
          "Work / activity links:",
          "",
          "What was rejected:",
          "",
          "How it felt:",
          "",
          "Structural critique:",
          "Focus on how document-centered systems miss real creation, not personal attacks.",
          "",
          "Can you prove you're an artist?",
        ].join("\n");
    setNewCategory("art_chat");
    setNewTitle(title);
    setNewContent(content);
    setShowNewPost(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleCreatePost() {
    if (!newTitle.trim() || !newContent.trim()) return;
    setPosting(true);
    try {
      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          category: newCategory,
          title: newTitle.trim(),
          content: newContent.trim(),
          imageUrls: newImages,
        }),
      });
      if (res.ok) {
        setNewTitle("");
        setNewContent("");
        setNewImages([]);
        setNewCategory("find_collab");
        setShowNewPost(false);
        mutatePosts();
      }
    } catch (e) {
      console.error(e);
    }
    setPosting(false);
  }

  async function handleLike(postId: string) {
    try {
      const res = await fetch(`/api/community/posts/${postId}/like`, {
        method: "POST",
        credentials: "include",
      });
      if (res.status === 401) { router.push("/login"); return; }
      const data = await res.json();
      if (data.post) {
        mutatePosts();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleComment(postId: string) {
    if (!commentText.trim()) return;
    setCommenting(true);
    try {
      const res = await fetch(`/api/community/posts/${postId}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: commentText.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.post) {
          mutatePosts();
        }
        setCommentText("");
      }
    } catch (e) {
      console.error(e);
    }
    setCommenting(false);
  }

  async function handleDeleteComment(postId: string, commentId: string) {
    if (!window.confirm("댓글을 삭제하시겠습니까?")) return;
    const res = await fetch(`/api/community/posts/${postId}/comment`, { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ commentId }) });
    if (res.ok) { const d = await res.json(); if (d.post) mutatePosts(); }
  }

  async function handleEditComment(postId: string, commentId: string) {
    if (!editingCommentText.trim()) return;
    if (!window.confirm("댓글을 수정하시겠습니까?")) return;
    const res = await fetch(`/api/community/posts/${postId}/comment`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ commentId, content: editingCommentText }) });
    if (res.ok) { const d = await res.json(); if (d.post) { mutatePosts(); setEditingCommentId(null); } }
  }

  async function handleShowLikedBy(postId: string) {
    if (showLikedByPostId === postId) { setShowLikedByPostId(null); return; }
    if (!likedByMap[postId]) {
      const res = await fetch(`/api/community/posts/${postId}/likes`);
      const d = await res.json().catch(() => ({ names: [] }));
      setLikedByMap((prev) => ({ ...prev, [postId]: d.names ?? [] }));
    }
    setShowLikedByPostId(postId);
  }

  async function translatePost(post: Post) {
    const postId = post.id;
    // Toggle off if already translated
    if (translations[postId]?.title) {
      setTranslations((prev) => { const next = { ...prev }; delete next[postId]; return next; });
      return;
    }
    // Mark loading
    setTranslations((prev) => ({ ...prev, [postId]: { loading: true } }));
    try {
        const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: [post.title, post.content], targetLang: lang }),
      });
      const data = await res.json().catch(() => null);
      const translated: string[] = data?.translated || [post.title, post.content];
      setTranslations((prev) => ({
        ...prev,
        [postId]: { ...prev[postId], title: translated[0], content: translated[1], loading: false },
      }));
    } catch (e) {
      console.error("Translation failed:", e);
      setTranslations((prev) => ({ ...prev, [postId]: { loading: false } }));
    }
  }

  async function translateComment(postId: string, comment: Comment) {
    if (translations[postId]?.comments?.[comment.id]) {
      setTranslations((prev) => {
        const next = { ...prev, [postId]: { ...prev[postId], comments: { ...prev[postId]?.comments } } };
        delete next[postId].comments![comment.id];
        return next;
      });
      return;
    }
    setTranslations((prev) => ({ ...prev, [postId]: { ...prev[postId], loading: true } }));
    try {
      const res = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texts: [comment.content], targetLang: lang }) });
      const data = await res.json().catch(() => null);
      const translated = data?.translated?.[0] || comment.content;
      setTranslations((prev) => ({ ...prev, [postId]: { ...prev[postId], loading: false, comments: { ...prev[postId]?.comments, [comment.id]: translated } } }));
    } catch {
      setTranslations((prev) => ({ ...prev, [postId]: { ...prev[postId], loading: false } }));
    }
  }

  async function handleGenerateMagazine() {
    if (!transcriptInput.trim()) return;
    setMagazineLoading(true);
    setMagazineError(null);
    try {
      const res = await fetch("/api/community/magazine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: transcriptInput,
          title: magazineTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMagazineError(data?.error || "생성 중 오류가 발생했습니다.");
        return;
      }
      setMagazineReport(data.report ?? null);
      setMagazineAnalysis(
        data.analysis === "llm" || data.analysis === "heuristic" ? data.analysis : null
      );
      setMagazinePdfBase64(data.pdfBase64 ?? "");
      setMagazineFileName(data.fileName ?? "community-magazine.pdf");
    } catch (error) {
      console.error(error);
      setMagazineError("생성 중 오류가 발생했습니다.");
    } finally {
      setMagazineLoading(false);
    }
  }

  async function handleTranscriptFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setTranscriptInput(text);
      setMagazineError(null);
    } catch (error) {
      console.error(error);
      setMagazineError("파일을 읽는 중 오류가 발생했습니다.");
    } finally {
      e.currentTarget.value = "";
    }
  }

  function downloadMagazinePdf() {
    if (!magazinePdfBase64) return;
    const bytes = Uint8Array.from(atob(magazinePdfBase64), (ch) => ch.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = magazineFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function timeAgo(ts: number): string {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return lang === "ko" ? "방금" : lang === "ja" ? "たった今" : "just now";
    if (mins < 60) return `${mins}${lang === "ko" ? "분 전" : lang === "ja" ? "分前" : "m ago"}`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}${lang === "ko" ? "시간 전" : lang === "ja" ? "時間前" : "h ago"}`;
    const days = Math.floor(hours / 24);
    return `${days}${lang === "ko" ? "일 전" : lang === "ja" ? "日前" : "d ago"}`;
  }

  function categoryLabel(key: string): string {
    return t(`community_cat_${key}`, lang);
  }

  if (!mounted) return null;

  return (
    <div style={{ minHeight: "100vh", background: "#FAF8F4" }}>
      <TopBar />

      <div style={{ maxWidth: 800, margin: "0 auto", padding: "48px 24px" }}>
        {/* Header */}
        <div style={{ marginBottom: 48 }}>
          <div style={{ fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", color: "#8B7355", marginBottom: 12 }}>
            {t("community_badge", lang)}
          </div>
          <h1 style={{ fontFamily: S, fontSize: 36, fontWeight: 400, color: "#1A1A1A", margin: "0 0 12px", lineHeight: 1.2 }}>
            {t("community_title", lang)}
          </h1>
          <p style={{ fontFamily: F, fontSize: 13, color: "#8A8580", lineHeight: 1.6, margin: 0 }}>
            {t("community_subtitle", lang)}
          </p>
        </div>

        <section style={{ background: "#FFFFFF", border: "1px solid #E8E3DB", padding: 24, marginBottom: 28 }}>
          <div style={{ fontFamily: F, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#8B7355", marginBottom: 8 }}>
            Community AI Magazine
          </div>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", margin: "0 0 16px", lineHeight: 1.6 }}>
            대화 로그를 붙여넣으면 오늘의 주제, 좋았던 의견, 핵심 요약을 자동으로 뽑아 PDF로 만들어 드립니다.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <label style={{ padding: "8px 12px", border: "1px solid #E8E3DB", background: "#FAF8F4", color: "#6E655B", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}>
              파일 업로드
              <input type="file" accept=".txt,.md,.json,text/plain,application/json" onChange={handleTranscriptFileChange} style={{ display: "none" }} />
            </label>
            <span style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2" }}>
              txt / md / json 지원
            </span>
          </div>
          <input
            type="text"
            value={magazineTitle}
            onChange={(e) => setMagazineTitle(e.target.value)}
            placeholder="매거진 제목"
            style={{ width: "100%", marginBottom: 12, padding: "10px 12px", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 12, outline: "none", boxSizing: "border-box" }}
          />
          <textarea
            value={transcriptInput}
            onChange={(e) => setTranscriptInput(e.target.value)}
            placeholder={"예시)\nA: 오늘 전시 기획 이야기해요\nB: 교육 프로그램 아이디어가 특히 좋았어요\nC: 커뮤니티 인터뷰를 묶어 뉴스레터처럼 만들면 좋겠어요"}
            rows={8}
            style={{ width: "100%", marginBottom: 12, padding: "12px", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 12, outline: "none", lineHeight: 1.7, boxSizing: "border-box", resize: "vertical" }}
          />
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: magazineError ? 10 : 0 }}>
            <button
              onClick={handleGenerateMagazine}
              disabled={magazineLoading || !transcriptInput.trim()}
              style={{ padding: "10px 16px", border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", cursor: magazineLoading ? "wait" : "pointer", opacity: transcriptInput.trim() ? 1 : 0.5 }}
            >
              {magazineLoading ? "분석 중..." : "분석 + PDF 생성"}
            </button>
            <button
              onClick={downloadMagazinePdf}
              disabled={!magazinePdfBase64}
              style={{ padding: "10px 16px", border: "1px solid #E8E3DB", background: "#FFFFFF", color: "#8A8580", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", cursor: magazinePdfBase64 ? "pointer" : "not-allowed", opacity: magazinePdfBase64 ? 1 : 0.5 }}
            >
              PDF 다운로드
            </button>
          </div>
          {magazineError && (
            <div style={{ fontFamily: F, fontSize: 11, color: "#A33A3A", marginBottom: 8 }}>
              {magazineError}
            </div>
          )}
          {magazineReport && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #F0EBE3" }}>
              {magazineAnalysis && (
                <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", marginBottom: 6 }}>
                  분석: {magazineAnalysis === "llm" ? "AI 요약" : "기본(키워드) 분석"}
                </div>
              )}
              <div style={{ fontFamily: F, fontSize: 11, color: "#8B7355", marginBottom: 8 }}>
                오늘의 주제: <strong style={{ color: "#1A1A1A" }}>{magazineReport.todayTopic}</strong>
              </div>
              <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginBottom: 6 }}>좋았던 의견</div>
              <div style={{ fontFamily: F, fontSize: 12, color: "#3A3A3A", lineHeight: 1.6, marginBottom: 10 }}>
                {magazineReport.goodOpinions.map((item, idx) => (
                  <div key={`good-${idx}`}>- {item}</div>
                ))}
              </div>
              <div style={{ fontFamily: F, fontSize: 11, color: "#8A8580", marginBottom: 6 }}>핵심 요약</div>
              <div style={{ fontFamily: F, fontSize: 12, color: "#3A3A3A", lineHeight: 1.6 }}>
                {magazineReport.keyTakeaways.map((item, idx) => (
                  <div key={`take-${idx}`}>- {item}</div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section style={{ background: "#FFFFFF", border: "1px solid #E8E3DB", padding: 24, marginBottom: 28 }}>
          <div style={{ fontFamily: F, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#8B7355", marginBottom: 8 }}>
            Rejected Artists / 증명되지 못한 예술가들
          </div>
          <p style={{ fontFamily: F, fontSize: 12, color: "#8A8580", margin: "0 0 12px", lineHeight: 1.7 }}>
            작품 이미지 + 짧은 감정 문장 + 구조 비판 포맷으로 사례를 모읍니다. 개인/기관 비난보다, 창작 현실을 놓치는 시스템 문제를 기록해 주세요.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
            <button
              onClick={applyRejectedArtistsTemplate}
              style={{ padding: "10px 14px", border: "1px solid #1A1A1A", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}
            >
              연재 템플릿으로 글쓰기
            </button>
            <a
              href="/rejected-artists/submit"
              style={{ padding: "10px 14px", border: "1px solid #E8E3DB", background: "#FFFFFF", color: "#6E655B", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", textDecoration: "none" }}
            >
              익명 제보 작성하기
            </a>
            <a
              href="/rejected-artists"
              style={{ padding: "10px 14px", border: "1px solid #E8E3DB", background: "#FFFFFF", color: "#6E655B", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", textDecoration: "none" }}
            >
              사례 아카이브 보기
            </a>
            <a
              href="/contact"
              style={{ padding: "10px 14px", border: "1px solid #E8E3DB", background: "#FFFFFF", color: "#6E655B", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", textDecoration: "none" }}
            >
              운영팀에 사례 보내기
            </a>
            <a
              href="https://www.threads.net/@noas_no_art_special"
              target="_blank"
              rel="noreferrer"
              style={{ padding: "10px 14px", border: "1px solid #E8E3DB", background: "#FFFFFF", color: "#6E655B", fontFamily: F, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", textDecoration: "none" }}
            >
              Threads에서 연재 보기
            </a>
          </div>
          <p style={{ fontFamily: F, fontSize: 11, color: "#B0AAA2", margin: 0 }}>
            Core line: “You can reject paperwork. Not creation.”
          </p>
        </section>

        {/* Category Tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 32, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setActiveCategory(cat.key)}
              style={{
                padding: "8px 16px",
                border: activeCategory === cat.key ? "1px solid #1A1A1A" : "1px solid #E8E3DB",
                background: activeCategory === cat.key ? "#1A1A1A" : "transparent",
                color: activeCategory === cat.key ? "#FDFBF7" : "#8A8580",
                fontFamily: F,
                fontSize: 10,
                fontWeight: 500,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                cursor: "pointer",
                transition: "all 0.3s ease",
              }}
              onMouseEnter={(e) => {
                if (activeCategory !== cat.key) {
                  e.currentTarget.style.borderColor = "#1A1A1A";
                  e.currentTarget.style.color = "#1A1A1A";
                }
              }}
              onMouseLeave={(e) => {
                if (activeCategory !== cat.key) {
                  e.currentTarget.style.borderColor = "#E8E3DB";
                  e.currentTarget.style.color = "#8A8580";
                }
              }}
            >
              {cat.emoji ? `${cat.emoji} ` : ""}{categoryLabel(cat.key)}
            </button>
          ))}
          </div>
          {session && (
            <button
              onClick={() => { setShowNewPost(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              style={{ padding: "8px 20px", border: "none", background: "#1A1A1A", color: "#FDFBF7", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer", whiteSpace: "nowrap" }}
            >
              + {t("community_new_post", lang)}
            </button>
          )}
        </div>

        {/* New Post Button / Form */}
        {session ? (
          !showNewPost ? (
            <button
              onClick={() => setShowNewPost(true)}
              style={{
                width: "100%",
                padding: "20px 28px",
                border: "1px solid #E8E3DB",
                background: "#FFFFFF",
                color: "#B0AAA2",
                fontFamily: F,
                fontSize: 13,
                textAlign: "left",
                cursor: "pointer",
                marginBottom: 32,
                transition: "all 0.3s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "#8B7355";
                e.currentTarget.style.color = "#4A4A4A";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "#E8E3DB";
                e.currentTarget.style.color = "#B0AAA2";
              }}
            >
              {t("community_write_prompt", lang)}
            </button>
          ) : (
            <div style={{ background: "#FFFFFF", border: "1px solid #E8E3DB", padding: 32, marginBottom: 32 }}>
              <div style={{ fontFamily: F, fontSize: 10, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#8B7355", marginBottom: 20 }}>
                {t("community_new_post", lang)}
              </div>

              {/* Category selector */}
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                {CATEGORIES.filter((c) => c.key !== "all").map((cat) => (
                  <button
                    key={cat.key}
                    onClick={() => setNewCategory(cat.key)}
                    style={{
                      padding: "6px 12px",
                      border: newCategory === cat.key ? "1px solid #8B7355" : "1px solid #E8E3DB",
                      background: newCategory === cat.key ? "rgba(139,115,85,0.08)" : "transparent",
                      color: newCategory === cat.key ? "#8B7355" : "#B0AAA2",
                      fontFamily: F,
                      fontSize: 9,
                      fontWeight: 500,
                      letterSpacing: "0.06em",
                      cursor: "pointer",
                    }}
                  >
                    {cat.emoji} {categoryLabel(cat.key)}
                  </button>
                ))}
              </div>

              <input
                type="text"
                placeholder={t("community_title_placeholder", lang)}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                style={{
                  width: "100%",
                  padding: "14px 0",
                  border: "none",
                  borderBottom: "1px solid #E8E3DB",
                  background: "transparent",
                  fontFamily: S,
                  fontSize: 22,
                  fontWeight: 400,
                  color: "#1A1A1A",
                  outline: "none",
                  marginBottom: 16,
                  boxSizing: "border-box",
                }}
              />

              <textarea
                placeholder={t("community_content_placeholder", lang)}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                rows={6}
                style={{
                  width: "100%",
                  padding: "14px 0",
                  border: "none",
                  borderBottom: "1px solid #E8E3DB",
                  background: "transparent",
                  fontFamily: F,
                  fontSize: 13,
                  color: "#4A4A4A",
                  outline: "none",
                  resize: "vertical",
                  lineHeight: 1.7,
                  marginBottom: 20,
                  boxSizing: "border-box",
                }}
              />
              <div style={{ marginBottom: 16 }}>
                <PostImagePicker images={newImages} onChange={setNewImages} lang={lang} />
              </div>

              <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
                <button
                  onClick={() => { setShowNewPost(false); setNewTitle(""); setNewContent(""); setNewImages([]); }}
                  style={{ padding: "10px 24px", border: "1px solid #E8E3DB", background: "transparent", color: "#8A8580", fontFamily: F, fontSize: 10, fontWeight: 500, letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer" }}
                >
                  {t("cancel", lang)}
                </button>
                <button
                  onClick={handleCreatePost}
                  disabled={posting || !newTitle.trim() || !newContent.trim()}
                  style={{
                    padding: "10px 24px",
                    border: "1px solid #1A1A1A",
                    background: "#1A1A1A",
                    color: "#FDFBF7",
                    fontFamily: F,
                    fontSize: 10,
                    fontWeight: 500,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    cursor: posting ? "wait" : "pointer",
                    opacity: (!newTitle.trim() || !newContent.trim()) ? 0.4 : 1,
                  }}
                >
                  {posting ? t("community_posting", lang) : t("community_publish", lang)}
                </button>
              </div>
            </div>
          )
        ) : (
          <div
            onClick={() => router.push("/login")}
            style={{
              width: "100%",
              padding: "20px 28px",
              border: "1px solid #E8E3DB",
              background: "#FFFFFF",
              fontFamily: F,
              fontSize: 13,
              color: "#8B7355",
              textAlign: "center",
              cursor: "pointer",
              marginBottom: 32,
              boxSizing: "border-box",
            }}
          >
            {t("community_login_to_post", lang)}
          </div>
        )}

        {/* Posts Feed */}
        {loading ? (
          <PostSkeleton count={3} />
        ) : posts.length === 0 ? (
          <div style={{ textAlign: "center", padding: 64, color: "#B0AAA2", fontFamily: F, fontSize: 13 }}>
            {t("community_no_posts", lang)}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {posts.map((post) => (
              <article
                key={post.id}
                style={{
                  background: "#FFFFFF",
                  border: post.pinned ? "1px solid #8B7355" : "1px solid #E8E3DB",
                  padding: 32,
                  transition: "all 0.3s ease",
                }}
              >
                {/* Post header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {/* Avatar */}
                    <div style={{
                      width: 36,
                      height: 36,
                      borderRadius: "50%",
                      background: post.authorRole === "artist" ? "#F0EBE3" : "#E8E3DB",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: F,
                      fontSize: 13,
                      fontWeight: 600,
                      color: "#8B7355",
                    }}>
                      {post.authorName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontFamily: F, fontSize: 12, fontWeight: 600, color: "#1A1A1A", letterSpacing: "0.02em" }}>
                        {post.authorName}
                      </div>
                      <div style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2", marginTop: 2 }}>
                        {post.authorRole === "artist" ? t("artist", lang) : t("gallery", lang)} · {timeAgo(post.createdAt)}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {post.pinned && (
                      <span style={{ fontFamily: F, fontSize: 9, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: "#8B7355", padding: "4px 8px", border: "1px solid #8B7355" }}>
                        {t("community_pinned", lang)}
                      </span>
                    )}
                    <span style={{
                      fontFamily: F,
                      fontSize: 9,
                      fontWeight: 500,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "#B0AAA2",
                      padding: "4px 10px",
                      border: "1px solid #E8E3DB",
                    }}>
                      {categoryLabel(post.category)}
                    </span>
                  </div>
                </div>

                {/* Post content */}
                <h2 style={{ fontFamily: S, fontSize: 22, fontWeight: 400, color: "#1A1A1A", margin: "0 0 12px", lineHeight: 1.3 }}>
                  {translations[post.id]?.title || post.title}
                </h2>
                <div style={{ fontFamily: F, fontSize: 13, color: "#4A4A4A", lineHeight: 1.8, whiteSpace: "pre-wrap", marginBottom: 12 }}>
                  {translations[post.id]?.content || post.content}
                </div>
                <PostImageGallery images={post.imageUrls?.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : []} />
                {/* Translate button */}
                <button
                  onClick={() => translatePost(post)}
                  disabled={translations[post.id]?.loading}
                  style={{
                    padding: "4px 12px",
                    border: "1px solid #E8E3DB",
                    background: translations[post.id]?.title ? "rgba(139,115,85,0.08)" : "transparent",
                    color: translations[post.id]?.title ? "#8B7355" : "#B0AAA2",
                    fontFamily: F,
                    fontSize: 10,
                    fontWeight: 500,
                    letterSpacing: "0.06em",
                    cursor: translations[post.id]?.loading ? "wait" : "pointer",
                    marginBottom: 16,
                    transition: "all 0.2s",
                  }}
                >
                  {translations[post.id]?.loading
                    ? (lang === "ko" ? "번역 중..." : "Translating...")
                    : translations[post.id]?.title
                      ? (lang === "ko" ? "원문 보기" : "Show original")
                      : (lang === "ko" ? "🌐 번역" : "🌐 Translate")}
                </button>

                {/* Actions bar */}
                <div style={{ display: "flex", alignItems: "center", gap: 24, paddingTop: 16, borderTop: "1px solid #F0EBE3" }}>
                  <button
                    onClick={() => handleLike(post.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 0",
                      border: "none",
                      background: "transparent",
                      color: post.liked ? "#8B7355" : "#B0AAA2",
                      fontFamily: F,
                      fontSize: 12,
                      cursor: "pointer",
                      transition: "color 0.2s",
                    }}
                    onMouseEnter={(e) => { if (!post.liked) e.currentTarget.style.color = "#8B7355"; }}
                    onMouseLeave={(e) => { if (!post.liked) e.currentTarget.style.color = "#B0AAA2"; }}
                  >
                    <span style={{ fontSize: 14 }}>{post.liked ? "♥" : "♡"}</span>
                    <span>{post.likeCount}</span>
                  </button>
                  {post.likeCount > 0 && (
                    <button onClick={() => handleShowLikedBy(post.id)} style={{ background: "none", border: "none", fontFamily: F, fontSize: 10, color: "#B0AAA2", cursor: "pointer", padding: 0 }}>
                      {showLikedByPostId === post.id ? "▲" : "누가 좋아했나요?"}
                    </button>
                  )}
                  {showLikedByPostId === post.id && likedByMap[post.id] && (
                    <span style={{ fontFamily: F, fontSize: 11, color: "#8A8580" }}>{likedByMap[post.id].join(", ")}</span>
                  )}

                  <button
                    onClick={() => setExpandedPostId(expandedPostId === post.id ? null : post.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 0",
                      border: "none",
                      background: "transparent",
                      color: "#B0AAA2",
                      fontFamily: F,
                      fontSize: 12,
                      cursor: "pointer",
                      transition: "color 0.2s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = "#8B7355"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = "#B0AAA2"; }}
                  >
                    <span style={{ fontSize: 14 }}>💬</span>
                    <span>{post.commentCount} {t("community_comments", lang)}</span>
                  </button>
                  <button
                    onClick={() => { navigator.clipboard.writeText(`https://www.rob-roleofbridge.com/community/${post.id}`).then(() => alert(lang === "ko" ? "링크가 복사되었습니다." : "Link copied!")); }}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 0", border: "none", background: "transparent", color: "#B0AAA2", fontFamily: F, fontSize: 12, cursor: "pointer", marginLeft: "auto" }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = "#8B7355"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = "#B0AAA2"; }}
                    title={lang === "ko" ? "링크 복사" : "Copy link"}
                  >
                    <span style={{ fontSize: 13 }}>🔗</span>
                  </button>
                </div>

                {/* Comments section */}
                {expandedPostId === post.id && (
                  <div style={{ marginTop: 20, paddingTop: 20, borderTop: "1px solid #F0EBE3" }}>
                    {post.comments.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 20 }}>
                        {post.comments.map((comment) => (
                          <div key={comment.id} style={{ paddingLeft: 16, borderLeft: "2px solid #F0EBE3" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                              <div style={{
                                width: 24,
                                height: 24,
                                borderRadius: "50%",
                                background: "#F0EBE3",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontFamily: F,
                                fontSize: 10,
                                fontWeight: 600,
                                color: "#8B7355",
                              }}>
                                {comment.authorName.charAt(0).toUpperCase()}
                              </div>
                              <span style={{ fontFamily: F, fontSize: 11, fontWeight: 600, color: "#1A1A1A" }}>
                                {comment.authorName}
                              </span>
                              <span style={{ fontFamily: F, fontSize: 10, color: "#B0AAA2" }}>
                                · {timeAgo(comment.createdAt)}
                              </span>
                            </div>
                            {editingCommentId === comment.id ? (
                              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                                <input value={editingCommentText} onChange={(e) => setEditingCommentText(e.target.value)} style={{ flex: 1, padding: "8px 12px", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 12, outline: "none" }} />
                                <button onClick={() => handleEditComment(post.id, comment.id)} style={{ padding: "8px 14px", background: "#1A1A1A", color: "#FDFBF7", border: "none", fontFamily: F, fontSize: 10, cursor: "pointer" }}>저장</button>
                                <button onClick={() => setEditingCommentId(null)} style={{ padding: "8px 14px", background: "transparent", color: "#8A8580", border: "1px solid #E8E3DB", fontFamily: F, fontSize: 10, cursor: "pointer" }}>취소</button>
                              </div>
                            ) : (
                              <>
                              <p style={{ fontFamily: F, fontSize: 12, color: "#4A4A4A", lineHeight: 1.6, margin: "0 0 4px" }}>
                                {translations[post.id]?.comments?.[comment.id] || comment.content}
                              </p>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <button
                                  onClick={() => translateComment(post.id, comment)}
                                  disabled={translations[post.id]?.loading}
                                  style={{ background: "none", border: "none", fontFamily: F, fontSize: 10, color: translations[post.id]?.comments?.[comment.id] ? "#8B7355" : "#B0AAA2", cursor: "pointer", padding: 0 }}
                                >
                                  {translations[post.id]?.loading ? (lang === "ko" ? "번역 중..." : "...") : translations[post.id]?.comments?.[comment.id] ? (lang === "ko" ? "원문" : "Original") : "🌐"}
                                </button>
                                {session?.userId === comment.authorId && (
                                  <>
                                    <button onClick={() => { setEditingCommentId(comment.id); setEditingCommentText(comment.content); }} style={{ background: "none", border: "none", fontFamily: F, fontSize: 10, color: "#B0AAA2", cursor: "pointer" }}>수정</button>
                                    <button onClick={() => handleDeleteComment(post.id, comment.id)} style={{ background: "none", border: "none", fontFamily: F, fontSize: 10, color: "#B0AAA2", cursor: "pointer" }}>삭제</button>
                                  </>
                                )}
                              </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Comment input */}
                    {session ? (
                      <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
                        <input
                          type="text"
                          placeholder={t("community_write_comment", lang)}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" && commentText.trim()) handleComment(post.id); }}
                          style={{
                            flex: 1,
                            padding: "12px 16px",
                            border: "1px solid #E8E3DB",
                            background: "transparent",
                            fontFamily: F,
                            fontSize: 12,
                            color: "#1A1A1A",
                            outline: "none",
                          }}
                        />
                        <button
                          onClick={() => handleComment(post.id)}
                          disabled={commenting || !commentText.trim()}
                          style={{
                            padding: "12px 20px",
                            border: "1px solid #1A1A1A",
                            background: "#1A1A1A",
                            color: "#FDFBF7",
                            fontFamily: F,
                            fontSize: 10,
                            fontWeight: 500,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            cursor: commenting ? "wait" : "pointer",
                            opacity: !commentText.trim() ? 0.4 : 1,
                          }}
                        >
                          {t("community_reply", lang)}
                        </button>
                      </div>
                    ) : (
                      <div
                        onClick={() => router.push("/login")}
                        style={{ fontFamily: F, fontSize: 12, color: "#8B7355", cursor: "pointer", textAlign: "center", padding: 12 }}
                      >
                        {t("community_login_to_comment", lang)}
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
