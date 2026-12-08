"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, reportMenuCopy } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";
import ContentMenu from "@/app/components/community/ContentMenu";
import PostImageGallery from "@/app/components/community/PostImageGallery";
import PostImagePicker from "@/app/components/community/PostImagePicker";
import TranslateBar from "@/app/components/community/TranslateBar";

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
  likeCount?: number;
  liked?: boolean;
  comments: Comment[];
};

export default function PostScreen({ id }: { id: string }) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const [post, setPost] = useState<Post | null>(null);
  const [topic, setTopic] = useState<{ slug: string; title: string; status: string } | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [shownPost, setShownPost] = useState<{ title: string; content: string } | null>(null);
  const [shownComments, setShownComments] = useState<Record<string, string>>({});
  const menu = reportMenuCopy(lang);

  async function load() {
    const res = await fetch(`/api/community/posts/${id}`, { credentials: "include" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "not found");
      setPost(null);
      return;
    }
    setPost(data.post);
    setTopic(data.topic);
    setTitle(data.post.title);
    setContent(data.post.content);
    setImages(data.post.imageUrls?.length ? data.post.imageUrls : data.post.imageUrl ? [data.post.imageUrl] : []);
    setError("");
  }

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
        setTitle(data.post.title);
        setContent(data.post.content);
        setImages(data.post.imageUrls?.length ? data.post.imageUrls : data.post.imageUrl ? [data.post.imageUrl] : []);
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

  async function savePost(event: React.FormEvent) {
    event.preventDefault();
    const res = await fetch(`/api/community/posts/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, imageUrls: images }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "save failed");
      return;
    }
    setEditing(false);
    await load();
  }

  async function removePost() {
    const res = await fetch(`/api/community/posts/${id}`, { method: "DELETE", credentials: "include" });
    if (res.ok) window.location.href = topic ? `/community/topics/${topic.slug}` : "/community";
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
    <CommunityChrome lang={lang} active={topic ? "topics" : "general"} writeHref={topic ? "/community?board=topic#write" : "/community?board=general#write"}>
      {topic && <Link href="/community?board=topic" style={{ fontFamily: F, color: colors.textMuted }}>{topic.title}</Link>}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <p style={{ fontFamily: F, fontSize: 12, color: colors.textMuted, margin: 0 }}>
          {post.pinned ? `${copy.pinned} · ` : ""}{post.authorName} · {timeAgo(new Date(post.createdAt).toISOString(), lang)}
        </p>
        <ContentMenu
          lang={lang}
          signedIn={Boolean(userId)}
          mine={mine}
          onEdit={editable ? () => setEditing((value) => !value) : undefined}
          onDelete={editable ? removePost : undefined}
          onReport={mine ? undefined : (reason) => report("post", post.id, reason)}
        />
      </div>
      {editing ? (
        <form onSubmit={savePost} style={{ display: "grid", gap: 10 }}>
          <input value={title} onChange={(event) => setTitle(event.target.value)} style={fieldStyle} />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} style={{ ...fieldStyle, minHeight: 140 }} />
          <PostImagePicker images={images} onChange={setImages} lang={lang} />
          <button type="submit" style={buttonStyle}>{copy.save}</button>
        </form>
      ) : (
        <>
          <h2 style={{ fontFamily: S, fontSize: "clamp(40px, 6vw, 68px)", fontWeight: 400, lineHeight: 0.95, letterSpacing: "-0.03em" }}>{shownTitle}</h2>
          <PostImageGallery images={photos} />
          <p style={{ fontFamily: F, fontSize: 16, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{shownContent}</p>
          <TranslateBar
            lang={lang}
            texts={[post.title, post.content]}
            onChange={(values) => setShownPost(values ? { title: values[0] || post.title, content: values[1] || post.content } : null)}
          />
        </>
      )}
      <button
        type="button"
        onClick={like}
        style={{ fontFamily: F, fontSize: 14, color: post.liked ? "#8B7355" : "#B0AAA2", background: "none", border: "none", padding: 0, cursor: "pointer" }}
      >
        <span>{post.liked ? "♥" : "♡"}</span> {post.likeCount ?? 0}
      </button>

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
      {error && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
    </CommunityChrome>
  );
}
