"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, extraTopicText, formatTopicPeriod } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { CommunityChrome, timeAgo } from "@/app/components/community/CommunityChrome";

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

  if (!topic && error) {
    return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{error}</p></CommunityChrome>;
  }
  if (!topic) return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{copy.community}</p></CommunityChrome>;

  const member = role === "artist" || role === "curator";
  const writable = member && topic.status !== "ARCHIVED" && topic.status !== "DRAFT";
  const period = formatTopicPeriod(topic.startsAt, topic.discussionEndsAt, lang);
  const body = extraTopicText(topic.title, topic.description, topic.question);

  return (
    <CommunityChrome lang={lang} active="topics" writeHref="/community/write?board=topic">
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
          {writable && <Link href="/community/write?board=topic" style={{ fontFamily: F, color: colors.textPrimary }}>{copy.write}</Link>}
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

      {error && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
    </CommunityChrome>
  );
}
