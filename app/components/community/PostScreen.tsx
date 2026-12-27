"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, reportMenuCopy } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";
import ContentMenu from "@/app/components/community/ContentMenu";
import PostImageGallery from "@/app/components/community/PostImageGallery";
import TranslateBar from "@/app/components/community/TranslateBar";
import { formatBoardDate } from "@/lib/community/boardList";
import { shareCommunityPostInBrowser } from "@/lib/community/sharePost";
import { prefixPublicPath, splitLocalePath } from "@/lib/history/localeUrl";

type Comment = {
  id: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
};

type Post = {
  id: string;
  title: string;
  content: string;
  imageUrl?: string;
  imageUrls?: string[];
  kind?: string;
  pinned?: boolean;
  authorId: string;
  authorName: string;
  createdAt: number;
  boardNumber?: number | null;
  viewCount?: number;
  likeCount?: number;
  liked?: boolean;
  comments: Comment[];
};

const shareButtonStyle = {
  minHeight: 36,
  padding: "0 14px",
  border: `1px solid ${colors.border}`,
  background: "#fff",
  color: colors.textPrimary,
  fontFamily: F,
  fontSize: 13,
  cursor: "pointer",
} as const;

const DELETE_COPY: Record<string, { confirm: string; failed: string }> = {
  ko: { confirm: "이 글을 삭제할까요? 삭제한 글은 복구할 수 없습니다.", failed: "글을 삭제하지 못했습니다. 다시 시도해 주세요." },
  en: { confirm: "Delete this post? This cannot be undone.", failed: "Could not delete the post. Please try again." },
  ja: { confirm: "この投稿を削除しますか？削除した投稿は元に戻せません。", failed: "投稿を削除できませんでした。もう一度お試しください。" },
  "zh-Hans": { confirm: "要删除这篇文章吗？删除后无法恢复。", failed: "无法删除文章，请重试。" },
  "zh-Hant": { confirm: "要刪除這篇文章嗎？刪除後無法復原。", failed: "無法刪除文章，請重試。" },
  fr: { confirm: "Supprimer cette publication ? Cette action est irréversible.", failed: "Impossible de supprimer la publication. Veuillez réessayer." },
};

export default function PostScreen({
  id,
  initialPost = null,
  initialTopic = null,
  initialUserId = null,
}: {
  id: string;
  initialPost?: Post | null;
  initialTopic?: { slug: string; title: string; status: string; room?: string | null } | null;
  initialUserId?: string | null;
}) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const [post, setPost] = useState<Post | null>(initialPost);
  const [topic, setTopic] = useState<{ slug: string; title: string; status: string; room?: string | null } | null>(initialTopic);
  const [userId, setUserId] = useState<string | null>(initialUserId);
  const [deleting, setDeleting] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shared, setShared] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [shownPost, setShownPost] = useState<{ title: string; content: string } | null>(null);
  const [shownComments, setShownComments] = useState<Record<string, string>>({});
  const menu = reportMenuCopy(lang);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/community/posts/${id}`, { credentials: "include" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setError(data.error || "not found");
          setPost(null);
          return;
        }
        setPost(data.post);
        setTopic(data.topic);
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("load failed");
      });
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setUserId(data.session?.userId ?? null);
        setRole(data.session?.role ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const key = `rob-community-view:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    fetch(`/api/community/posts/${id}/view`, { method: "POST", credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.viewCount === "number") {
          setPost((current) => current ? { ...current, viewCount: data.viewCount } : current);
        }
      })
      .catch(() => {});
  }, [id]);

  async function sendComment(event: React.FormEvent) {
    event.preventDefault();
    const res = await fetch(`/api/community/posts/${id}/comment`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, parentCommentId: replyTo }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "comment failed");
      return;
    }
    setText("");
    setReplyTo(null);
    if (data.post) setPost(data.post);
  }

  async function removePost() {
    if (deleting) return;
    const deleteCopy = DELETE_COPY[lang] ?? DELETE_COPY.en;
    if (!window.confirm(deleteCopy.confirm)) return;
    setDeleting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/community/posts/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("delete failed");
      const destination = topic?.room === "reading" ? "/community?board=reading" : topic ? "/community?board=topic" : "/community?board=general";
      window.location.href = prefixPublicPath(destination, splitLocalePath(window.location.pathname).locale);
    } catch {
      setError(deleteCopy.failed);
      setDeleting(false);
    }
  }

  async function changeComment(commentId: string, next: string, method: "PATCH" | "DELETE") {
    const res = await fetch(`/api/community/posts/${id}/comment`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, content: next }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.post) setPost(data.post);
    else setError(data.error || "comment failed");
  }

  async function share() {
    if (!post) return;
    try {
      const result = await shareCommunityPostInBrowser(post.id, shownPost?.title ?? post.title);
      if (result === "copied") {
        setShared(true);
        setError("");
        setNotice(copy.shareCopied);
      }
    } catch {
      setNotice("");
      setError(copy.shareFailed);
    }
  }

  async function like() {
    const res = await fetch(`/api/community/posts/${id}/like`, { method: "POST", credentials: "include" });
    if (res.status === 401) {
      window.location.href = `/login?role=artist&redirect=/community/posts/${id}`;
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.post) setPost(data.post);
    else setError(data.error || "like failed");
  }

  async function report(targetType: string, targetId: string, reason: string) {
    const res = await fetch("/api/community/reports", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, targetId, reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setError("");
      setNotice(menu.reported);
    } else {
      setNotice("");
      setError(data.error || "report failed");
    }
  }

  if (!post) {
    return <CommunityChrome lang={lang} active={topic ? "topics" : "general"}><p style={{ fontFamily: F }}>{error || copy.community}</p></CommunityChrome>;
  }

  const roots = post.comments.filter((comment) => !comment.parentId);
  const repliesOf = (parentId: string) => post.comments.filter((comment) => comment.parentId === parentId);
  const canWrite = (role === "artist" || role === "curator") && topic?.status !== "ARCHIVED" && topic?.status !== "DRAFT";
  const mine = userId === post.authorId;
  const editable = mine && topic?.status !== "ARCHIVED";
  const photos = post.imageUrls?.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : [];

  function commentMenu(comment: Comment) {
    const own = userId === comment.authorId;
    return (
      <ContentMenu
        lang={lang}
        signedIn={Boolean(userId)}
        mine={own}
        onEdit={own ? () => setDrafts((current) => ({ ...current, [comment.id]: current[comment.id] ?? comment.content })) : undefined}
        onDelete={own ? () => changeComment(comment.id, "", "DELETE") : undefined}
        onReport={own ? undefined : (reason) => report("comment", comment.id, reason)}
      />
    );
  }

  const shownTitle = shownPost?.title ?? post.title;
  const shownContent = shownPost?.content ?? post.content;

  return (
    <CommunityChrome lang={lang} active={topic?.room === "reading" ? "reading" : topic ? "topics" : "general"} writeHref={topic?.room === "reading" ? "/community/write?board=reading" : topic ? "/community/write?board=topic" : "/community/write?board=general"}>
      {topic && <Link href={topic.room === "reading" ? "/community?board=reading" : "/community?board=topic"} style={{ fontFamily: F, color: colors.textMuted }}>{topic.title}</Link>}
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontFamily: F, fontSize: 12, color: colors.textMuted, margin: 0 }}>
          {post.boardNumber ? `${post.boardNumber} · ` : ""}{post.pinned ? `${copy.pinned} · ` : ""}{post.authorName} · {formatBoardDate(post.createdAt)} · {copy.viewsColumn} {post.viewCount ?? 0}
        </p>
        {editable ? (
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                window.location.href = prefixPublicPath(`/community/posts/${id}/edit`, splitLocalePath(window.location.pathname).locale);
              }}
              style={shareButtonStyle}
            >
              {menu.edit}
            </button>
            <button type="button" disabled={deleting} onClick={removePost} style={shareButtonStyle}>
              {menu.remove}
            </button>
          </div>
        ) : (
          <ContentMenu
            lang={lang}
            signedIn={Boolean(userId)}
            mine={mine}
            onReport={mine ? undefined : (reason) => report("post", post.id, reason)}
          />
        )}
      </div>
      {error === (DELETE_COPY[lang] ?? DELETE_COPY.en).failed && (
        <p role="alert" style={{ fontFamily: F, color: colors.error, margin: "12px 0 0" }}>{error}</p>
      )}
      <h2 style={{ fontFamily: S, fontSize: "clamp(32px, 5vw, 48px)", fontWeight: 400, lineHeight: 1.25, letterSpacing: "-0.03em", margin: "20px 0 40px" }}>{shownTitle}</h2>
      <PostImageGallery images={photos} />
      <p style={{ fontFamily: F, fontSize: 17, lineHeight: 1.9, whiteSpace: "pre-wrap", margin: 0 }}>{shownContent}</p>
      <TranslateBar
        lang={lang}
        texts={[post.title, post.content]}
        onChange={(values) => setShownPost(values ? { title: values[0] || post.title, content: values[1] || post.content } : null)}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={like}
          style={{ fontFamily: F, fontSize: 14, color: post.liked ? "#8B7355" : "#B0AAA2", background: "none", border: "none", padding: 0, cursor: "pointer" }}
        >
          <span>{post.liked ? "♥" : "♡"}</span> {post.likeCount ?? 0}
        </button>
        <button type="button" onClick={share} style={shareButtonStyle}>
          {shared ? copy.shareCopied : copy.share}
        </button>
      </div>

      <section style={{ marginTop: 28 }}>
        <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>{copy.comments}</h3>
        {roots.map((comment) => (
          <div key={comment.id} style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 12, marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{comment.authorName} · {timeAgo(new Date(comment.createdAt).toISOString(), lang)}</div>
              {commentMenu(comment)}
            </div>
            <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{shownComments[comment.id] ?? comment.content}</p>
            <TranslateBar lang={lang} texts={[comment.content]} onChange={(values) => setShownComments((current) => ({ ...current, [comment.id]: values?.[0] ?? comment.content }))} />
            {drafts[comment.id] != null && (
              <form onSubmit={(event) => { event.preventDefault(); changeComment(comment.id, drafts[comment.id], "PATCH").then(() => setDrafts((current) => { const next = { ...current }; delete next[comment.id]; return next; })); }} style={{ display: "grid", gap: 8 }}>
                <textarea value={drafts[comment.id]} onChange={(event) => setDrafts((current) => ({ ...current, [comment.id]: event.target.value }))} style={{ ...fieldStyle, minHeight: 80 }} />
                <button type="submit" style={buttonStyle}>{copy.save}</button>
              </form>
            )}
            {canWrite && <button type="button" onClick={() => setReplyTo(comment.id)} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: "none" }}>{copy.reply}</button>}
            {repliesOf(comment.id).map((reply) => (
              <div key={reply.id} style={{ marginLeft: 16, borderLeft: `2px solid ${colors.border}`, paddingLeft: 12 }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{reply.authorName} · {timeAgo(new Date(reply.createdAt).toISOString(), lang)}</div>
                  {commentMenu(reply)}
                </div>
                <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{shownComments[reply.id] ?? reply.content}</p>
                <TranslateBar lang={lang} texts={[reply.content]} onChange={(values) => setShownComments((current) => ({ ...current, [reply.id]: values?.[0] ?? reply.content }))} />
                {drafts[reply.id] != null && (
                  <form onSubmit={(event) => { event.preventDefault(); changeComment(reply.id, drafts[reply.id], "PATCH").then(() => setDrafts((current) => { const next = { ...current }; delete next[reply.id]; return next; })); }} style={{ display: "grid", gap: 8 }}>
                    <textarea value={drafts[reply.id]} onChange={(event) => setDrafts((current) => ({ ...current, [reply.id]: event.target.value }))} style={{ ...fieldStyle, minHeight: 80 }} />
                    <button type="submit" style={buttonStyle}>{copy.save}</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        ))}
        {canWrite ? (
          <form onSubmit={sendComment} style={{ display: "grid", gap: 8, marginTop: 16 }}>
            {replyTo && <div style={{ fontFamily: F, fontSize: 12 }}>{copy.reply}</div>}
            <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder={replyTo ? copy.reply : copy.comment} style={{ ...fieldStyle, minHeight: 90 }} required />
            <button type="submit" style={buttonStyle}>{replyTo ? copy.reply : copy.comment}</button>
          </form>
        ) : (
          <p style={{ fontFamily: F }}>
            <Link href={`/login?role=artist&redirect=/community/posts/${id}`}>{copy.login}</Link>
          </p>
        )}
      </section>
      {notice && <p style={{ fontFamily: F, color: colors.success }}>{notice}</p>}
      {error && error !== (DELETE_COPY[lang] ?? DELETE_COPY.en).failed && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
    </CommunityChrome>
  );
}
