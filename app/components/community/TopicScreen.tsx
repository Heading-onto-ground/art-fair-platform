"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, extraTopicText, formatTopicPeriod } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";
import PostImagePicker from "@/app/components/community/PostImagePicker";

type Post = {
  id: string;
  title: string;
  content: string;
  imageUrl?: string | null;
  kind: string;
  pinned: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
  commentCount: number;
};

type Topic = {
  slug: string;
  title: string;
  description: string;
  question: string;
  status: string;
  startsAt?: string | null;
  participationNote: string | null;
  discussionEndsAt: string | null;
  coverImage: string | null;
};

export default function TopicScreen({ slug }: { slug: string }) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(`/api/community/topics/${slug}`, { credentials: "include" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "not found");
      setTopic(null);
      return;
    }
    setTopic(data.topic);
    setPosts(data.posts || []);
    setError("");
  }

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/community/topics/${slug}`, { credentials: "include" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setError(data.error || "not found");
          setTopic(null);
          return;
        }
        setTopic(data.topic);
        setPosts(data.posts || []);
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("load failed");
      });
    fetch(`/api/community/topics/${slug}/view`, { method: "POST", credentials: "include" }).catch(() => {});
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setRole(data.session?.role ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function publishPost(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const res = await fetch(`/api/community/topics/${slug}/posts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, kind: "DISCUSSION", imageUrls: images }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "post failed");
      return;
    }
    setTitle("");
    setContent("");
    setImages([]);
    setNotice(copy.save);
    await load();
  }

  if (!topic && error) {
    return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{error}</p></CommunityChrome>;
  }
  if (!topic) return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{copy.community}</p></CommunityChrome>;

  const member = role === "artist" || role === "curator";
  const writable = member && topic.status !== "ARCHIVED" && topic.status !== "DRAFT";
  const period = formatTopicPeriod(topic.startsAt, topic.discussionEndsAt, lang);
  const body = extraTopicText(topic.title, topic.description, topic.question);

  return (
    <CommunityChrome lang={lang} active="topics" writeHref="#write">
      <article>
        {topic.coverImage && <img src={topic.coverImage} alt="" style={{ width: "100%", maxHeight: 360, objectFit: "cover" }} />}
        <p style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", color: colors.accent }}>{copy.currentTopic}</p>
        {period && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted }}>{period}</p>}
        <h2 style={{ fontFamily: S, fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 400, margin: "8px 0" }}>{topic.title}</h2>
        {body && <p style={{ fontFamily: F, fontSize: 15, lineHeight: 1.7 }}>{body}</p>}
        {topic.participationNote && topic.participationNote.trim() !== topic.title.trim() && (
          <p style={{ fontFamily: F, fontSize: 14, color: colors.textSecondary }}>{topic.participationNote}</p>
        )}
        {!member && (
          <p style={{ fontFamily: F, fontSize: 13 }}>
            <Link href={`/login?redirect=${encodeURIComponent(`/community/topics/${slug}`)}`} style={{ color: colors.textPrimary }}>{copy.login}</Link>
            {" · "}{copy.loginHint}
          </p>
        )}
      </article>

      <section style={{ marginTop: 36 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h3 style={{ fontFamily: S, fontSize: 32, fontWeight: 400 }}>{copy.postsHeading}</h3>
          {writable && <a href="#write" style={{ fontFamily: F, color: colors.textPrimary }}>{copy.write}</a>}
        </div>
        {posts.length === 0 && <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyPosts}</p>}
        <div style={{ display: "grid", gap: 14 }}>
          {posts.map((post) => (
            <Link key={post.id} href={`/community/posts/${post.id}`} style={{ textDecoration: "none", color: "inherit", borderTop: `1px solid ${colors.border}`, paddingTop: 12 }}>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>
                {post.pinned ? `${copy.pinned} · ` : ""}{post.authorName} · {timeAgo(post.createdAt, lang)}
              </div>
              <div style={{ fontFamily: S, fontSize: 26 }}>{post.title}</div>
              <div style={{ fontFamily: F, fontSize: 14, color: colors.textSecondary, whiteSpace: "pre-wrap" }}>{post.content.slice(0, 180)}</div>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{copy.comments} {post.commentCount}</div>
            </Link>
          ))}
        </div>
      </section>

      {writable && (
        <form id="write" onSubmit={publishPost} style={{ marginTop: 28, display: "grid", gap: 10 }}>
          <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400, marginBottom: 0 }}>{copy.write}</h3>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={copy.write} style={fieldStyle} required />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={copy.statement} style={{ ...fieldStyle, minHeight: 120 }} required />
          <PostImagePicker images={images} onChange={setImages} lang={lang} />
          <button type="submit" disabled={busy} style={buttonStyle}>{copy.write}</button>
        </form>
      )}
      {error && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
      {notice && <p style={{ fontFamily: F, color: colors.success }}>{notice}</p>}
    </CommunityChrome>
  );
}
