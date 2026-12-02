"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, postKindLabel, topicStatusLabel } from "@/lib/community/copy";
import { colors, F, S } from "@/lib/design";
import { CommunityChrome, timeAgo } from "@/app/components/community/CommunityChrome";

type TopicCard = {
  slug: string;
  title: string;
  description: string;
  question: string;
  status: string;
  coverImage: string | null;
  activeArtists: number;
  discussionArtists: number;
  submittingArtists: number;
  submissionCount: number;
  submissionDeadline: string | null;
};

type Discussion = {
  id: string;
  title: string;
  authorName: string;
  kind: string;
  createdAt: string;
  commentCount: number;
  topicSlug: string | null;
  topicTitle: string | null;
};

type Work = {
  id: string;
  title: string | null;
  imageUrl: string;
  artistName: string;
  artistPublicId: string;
  topicSlug: string | null;
  publicConsent: boolean;
};

export default function CommunityHome({ mode = "home" }: { mode?: "home" | "topics" | "works" | "archive" }) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const [topics, setTopics] = useState<TopicCard[]>([]);
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [works, setWorks] = useState<Work[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const url = mode === "archive" ? "/api/community/topics?scope=archive" : "/api/community/topics?view=home";
    fetch(url, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        setTopics(Array.isArray(data.topics) ? data.topics : []);
        setDiscussions(Array.isArray(data.discussions) ? data.discussions : []);
        setWorks(Array.isArray(data.works) ? data.works : []);
        if (data.error) setError(String(data.error));
      })
      .catch(() => setError("load failed"));
  }, [mode]);

  const featured = topics[0];
  const active = mode === "archive" ? "archive" : mode === "works" ? "works" : mode === "topics" ? "topics" : "home";

  return (
    <CommunityChrome lang={lang} active={active} writeHref={featured ? `/community/topics/${featured.slug}#write` : "/community/topics"}>
      {error && (
        <p style={{ fontFamily: F, color: colors.error }}>
          {lang === "ko" ? "주제 목록을 아직 불러오지 못했습니다." : "Topics could not be loaded yet."}
        </p>
      )}
      {mode !== "works" && featured && (
        <section style={{ border: `1px solid ${colors.border}`, background: colors.bgCard, padding: 20 }}>
          <div style={{ fontFamily: F, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: colors.accent }}>
            {mode === "archive" ? copy.archived : copy.currentTopic}
          </div>
          {featured.coverImage && (
            <img src={featured.coverImage} alt="" style={{ width: "100%", maxHeight: 280, objectFit: "cover", marginTop: 14 }} />
          )}
          <h2 style={{ fontFamily: S, fontSize: "clamp(28px, 5vw, 44px)", fontWeight: 400, margin: "14px 0 8px" }}>{featured.title}</h2>
          <p style={{ fontFamily: S, fontSize: 22, margin: 0 }}>{featured.question}</p>
          <p style={{ fontFamily: F, fontSize: 14, lineHeight: 1.6, color: colors.textSecondary }}>{featured.description}</p>
          <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted }}>
            {topicStatusLabel(featured.status, lang)} · {copy.activeArtists} {featured.activeArtists} · {copy.discussionArtists} {featured.discussionArtists} · {copy.submittedWorks} {featured.submissionCount}
          </p>
          <Link href={`/community/topics/${featured.slug}`} style={{ fontFamily: F, color: colors.textPrimary }}>{copy.write}</Link>
        </section>
      )}
      {mode !== "works" && topics.length === 0 && <p style={{ fontFamily: F, fontSize: 15, lineHeight: 1.6 }}>{copy.emptyTopics}</p>}
      {mode !== "archive" && mode !== "works" && (
        <section id="discussions" style={{ marginTop: 32 }}>
          <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>{copy.recentDiscussion}</h3>
          {discussions.length === 0 && <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyPosts}</p>}
          <div style={{ display: "grid", gap: 12 }}>
            {discussions.map((post) => (
              <Link key={post.id} href={`/community/posts/${post.id}`} style={{ textDecoration: "none", color: "inherit", borderTop: `1px solid ${colors.border}`, paddingTop: 12 }}>
                <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{post.authorName} · {timeAgo(post.createdAt, lang)} · {postKindLabel(post.kind, lang)}</div>
                <div style={{ fontFamily: S, fontSize: 24, marginTop: 4 }}>{post.title}</div>
                <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{post.topicTitle} · {copy.comments} {post.commentCount}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {mode !== "archive" && (
        <section style={{ marginTop: 32 }}>
          <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400 }}>{copy.topicWorks}</h3>
          {works.length === 0 && <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyWorks}</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
            {works.map((work) => (
              <Link key={work.id} href={work.topicSlug ? `/community/topics/${work.topicSlug}` : "/community"} style={{ textDecoration: "none", color: "inherit" }}>
                <img src={work.imageUrl} alt={work.title || ""} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", background: colors.bgSecondary }} />
                <div style={{ fontFamily: F, fontSize: 13, marginTop: 6 }}>{work.title || copy.works}</div>
                <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{work.artistName}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {mode !== "works" && topics.length > 1 && (
        <section style={{ marginTop: 32, display: "grid", gap: 12 }}>
          {topics.slice(1).map((topic) => (
            <Link key={topic.slug} href={`/community/topics/${topic.slug}`} style={{ textDecoration: "none", color: "inherit", border: `1px solid ${colors.border}`, padding: 16 }}>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.accent }}>{topicStatusLabel(topic.status, lang)}</div>
              <div style={{ fontFamily: S, fontSize: 28 }}>{topic.title}</div>
              <div style={{ fontFamily: F, fontSize: 14 }}>{topic.question}</div>
            </Link>
          ))}
        </section>
      )}
    </CommunityChrome>
  );
}
