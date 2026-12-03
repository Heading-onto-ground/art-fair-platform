"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, postKindLabel } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";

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
  kind?: string;
  pinned?: boolean;
  authorId: string;
  authorName: string;
  createdAt: number;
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
  const [error, setError] = useState("");
  const [reason, setReason] = useState("spam");
  const [drafts, setDrafts] = useState<Record<string, string>>({});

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
      body: JSON.stringify({ title, content }),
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

  async function report(targetType: string, targetId: string) {
    const res = await fetch("/api/community/reports", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, targetId, reason }),
    });
    const data = await res.json().catch(() => ({}));
    setError(res.ok ? "" : data.error || "report failed");
  }

  if (!post) {
    return <CommunityChrome lang={lang} active="discussions"><p style={{ fontFamily: F }}>{error || copy.community}</p></CommunityChrome>;
  }

  const roots = post.comments.filter((comment) => !comment.parentId);
  const repliesOf = (parentId: string) => post.comments.filter((comment) => comment.parentId === parentId);
  const canWrite = (role === "artist" || role === "curator") && topic?.status !== "ARCHIVED" && topic?.status !== "DRAFT";
  const mine = userId === post.authorId;

  return (
    <CommunityChrome lang={lang} active="discussions">
      {topic && <Link href={`/community/topics/${topic.slug}`} style={{ fontFamily: F, color: colors.textMuted }}>{topic.title}</Link>}
      <p style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>
        {post.pinned ? `${copy.pinned} · ` : ""}{post.authorName} · {timeAgo(new Date(post.createdAt).toISOString(), lang)} · {postKindLabel(post.kind || "DISCUSSION", lang)}
      </p>
      {editing ? (
        <form onSubmit={savePost} style={{ display: "grid", gap: 10 }}>
          <input value={title} onChange={(event) => setTitle(event.target.value)} style={fieldStyle} />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} style={{ ...fieldStyle, minHeight: 140 }} />
          <button type="submit" style={buttonStyle}>{copy.save}</button>
        </form>
      ) : (
        <>
          <h2 style={{ fontFamily: S, fontSize: "clamp(40px, 6vw, 68px)", fontWeight: 400, lineHeight: 0.95, letterSpacing: "-0.03em" }}>{post.title}</h2>
          {post.imageUrl && <img src={post.imageUrl} alt="" style={{ width: "100%", maxHeight: 480, objectFit: "contain", background: colors.bgSecondary }} />}
          <p style={{ fontFamily: F, fontSize: 16, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{post.content}</p>
        </>
      )}
      {mine && topic?.status !== "ARCHIVED" && (
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={() => setEditing((value) => !value)} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.edit}</button>
          <button type="button" onClick={removePost} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.remove}</button>
        </div>
      )}
      {userId && (
        <form onSubmit={(event) => { event.preventDefault(); report("post", post.id); }} style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <select value={reason} onChange={(event) => setReason(event.target.value)} style={{ ...fieldStyle, width: "auto" }} aria-label={copy.report}>
            <option value="spam">spam</option>
            <option value="harassment">harassment</option>
            <option value="copyright">copyright</option>
            <option value="other">other</option>
          </select>
          <button type="submit" style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.report}</button>
        </form>
      )}

      <section style={{ marginTop: 28 }}>
        <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>{copy.comments}</h3>
        {roots.map((comment) => (
          <div key={comment.id} style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 12, marginTop: 12 }}>
            <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{comment.authorName} · {timeAgo(new Date(comment.createdAt).toISOString(), lang)}</div>
            <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{comment.content}</p>
            {userId === comment.authorId && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={() => setDrafts((current) => ({ ...current, [comment.id]: current[comment.id] ?? comment.content }))} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.edit}</button>
                <button type="button" onClick={() => changeComment(comment.id, "", "DELETE")} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.remove}</button>
              </div>
            )}
            {drafts[comment.id] != null && (
              <form onSubmit={(event) => { event.preventDefault(); changeComment(comment.id, drafts[comment.id], "PATCH").then(() => setDrafts((current) => { const next = { ...current }; delete next[comment.id]; return next; })); }} style={{ display: "grid", gap: 8 }}>
                <textarea value={drafts[comment.id]} onChange={(event) => setDrafts((current) => ({ ...current, [comment.id]: event.target.value }))} style={{ ...fieldStyle, minHeight: 80 }} />
                <button type="submit" style={buttonStyle}>{copy.save}</button>
              </form>
            )}
            {canWrite && <button type="button" onClick={() => setReplyTo(comment.id)} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: "none" }}>{copy.reply}</button>}
            {repliesOf(comment.id).map((reply) => (
              <div key={reply.id} style={{ marginLeft: 16, borderLeft: `2px solid ${colors.border}`, paddingLeft: 12 }}>
                <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{reply.authorName} · {timeAgo(new Date(reply.createdAt).toISOString(), lang)}</div>
                <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{reply.content}</p>
                {userId === reply.authorId && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={() => setDrafts((current) => ({ ...current, [reply.id]: current[reply.id] ?? reply.content }))} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.edit}</button>
                    <button type="button" onClick={() => changeComment(reply.id, "", "DELETE")} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.remove}</button>
                  </div>
                )}
                {drafts[reply.id] != null && (
                  <form onSubmit={(event) => { event.preventDefault(); changeComment(reply.id, drafts[reply.id], "PATCH").then(() => setDrafts((current) => { const next = { ...current }; delete next[reply.id]; return next; })); }} style={{ display: "grid", gap: 8 }}>
                    <textarea value={drafts[reply.id]} onChange={(event) => setDrafts((current) => ({ ...current, [reply.id]: event.target.value }))} style={{ ...fieldStyle, minHeight: 80 }} />
                    <button type="submit" style={buttonStyle}>{copy.save}</button>
                  </form>
                )}
                {userId && <button type="button" onClick={() => report("comment", reply.id)} style={{ ...buttonStyle, background: "transparent", color: colors.textMuted, border: "none" }}>{copy.report}</button>}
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
      {error && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
    </CommunityChrome>
  );
}
