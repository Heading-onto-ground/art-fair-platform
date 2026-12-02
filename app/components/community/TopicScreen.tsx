"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/useLanguage";
import { communityText, postKindLabel, topicStatusLabel } from "@/lib/community/copy";
import { ARTIST_POST_KINDS } from "@/lib/community/policy";
import { colors, F, S } from "@/lib/design";
import { buttonStyle, CommunityChrome, fieldStyle, timeAgo } from "@/app/components/community/CommunityChrome";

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

type Submission = {
  id: string;
  title: string | null;
  imageUrl: string;
  artistName: string;
  artistPublicId: string;
  artistUserId: string;
  medium: string | null;
  caption: string | null;
  interpretation: string;
  year: number | null;
  dimensions: string | null;
  publicConsent: boolean;
};

type Topic = {
  slug: string;
  title: string;
  description: string;
  question: string;
  status: string;
  participationNote: string | null;
  allowedMedia: string | null;
  submissionDeadline: string | null;
  discussionEndsAt: string | null;
  activeArtists: number;
  discussionArtists: number;
  submittingArtists: number;
  postCount: number;
  submissionCount: number;
  coverImage: string | null;
};

type ArtworkOption = { id: string; title: string | null; imageUrl: string };

async function readImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("unsupported image type");
  }
  if (file.size > 1_400_000) throw new Error("image too large");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
  return dataUrl;
}

export default function TopicScreen({ slug }: { slug: string }) {
  const { lang } = useLanguage();
  const copy = communityText(lang);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [artworks, setArtworks] = useState<ArtworkOption[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [kind, setKind] = useState("DISCUSSION");
  const [imageUrl, setImageUrl] = useState("");
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [artworkId, setArtworkId] = useState("");
  const [interpretation, setInterpretation] = useState("");
  const [year, setYear] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [medium, setMedium] = useState("");
  const [workTitle, setWorkTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [workImage, setWorkImage] = useState("");
  const [publicConsent, setPublicConsent] = useState(false);
  const [inPortfolio, setInPortfolio] = useState(false);
  const [selected, setSelected] = useState<Submission | null>(null);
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
    setSubmissions(data.submissions || []);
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
        setSubmissions(data.submissions || []);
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
        setUserId(data.session?.userId ?? null);
        if (data.session?.role === "artist") {
          fetch("/api/artist/artworks", { credentials: "include" })
            .then((res) => res.json())
            .then((body) => {
              if (!cancelled) setArtworks(Array.isArray(body.artworks) ? body.artworks : []);
            })
            .catch(() => {});
        }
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
      body: JSON.stringify({ title, content, kind, imageUrl: imageUrl || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "post failed");
      return;
    }
    setTitle("");
    setContent("");
    setImageUrl("");
    setNotice(copy.save);
    await load();
  }

  async function publishWork(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    const payload = mode === "existing"
      ? { artworkId, interpretation, year, dimensions, publicConsent }
      : {
          artwork: { title: workTitle, caption, medium, imageUrl: workImage },
          interpretation,
          year,
          dimensions,
          publicConsent,
          inPortfolio,
        };
    const res = await fetch(`/api/community/topics/${slug}/submissions`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "submit failed");
      return;
    }
    setInterpretation("");
    setNotice(copy.save);
    await load();
  }

  async function withdraw(id: string) {
    const res = await fetch(`/api/community/topics/${slug}/submissions`, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submissionId: id }),
    });
    if (res.ok) {
      setSelected(null);
      await load();
    }
  }

  if (!topic && error) {
    return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{error}</p></CommunityChrome>;
  }
  if (!topic) return <CommunityChrome lang={lang} active="topics"><p style={{ fontFamily: F }}>{copy.community}</p></CommunityChrome>;

  const artist = role === "artist";
  const writable = artist && topic.status !== "ARCHIVED" && topic.status !== "DRAFT";
  const submittable = artist && (topic.status === "CREATION" || topic.status === "SUBMISSION");

  return (
    <CommunityChrome lang={lang} active="topics" writeHref="#write">
      <article>
        {topic.coverImage && <img src={topic.coverImage} alt="" style={{ width: "100%", maxHeight: 360, objectFit: "cover" }} />}
        <p style={{ fontFamily: F, fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", color: colors.accent }}>
          {topicStatusLabel(topic.status, lang)}
        </p>
        <h2 style={{ fontFamily: S, fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 400, margin: "8px 0" }}>{topic.title}</h2>
        <p style={{ fontFamily: S, fontSize: 26, marginTop: 0 }}>{topic.question}</p>
        <p style={{ fontFamily: F, fontSize: 15, lineHeight: 1.7 }}>{topic.description}</p>
        {topic.participationNote && <p style={{ fontFamily: F, fontSize: 14, color: colors.textSecondary }}>{topic.participationNote}</p>}
        {topic.allowedMedia && <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted }}>{copy.medium}: {topic.allowedMedia}</p>}
        <p style={{ fontFamily: F, fontSize: 13, color: colors.textMuted }}>
          {copy.activeArtists} {topic.activeArtists} · {copy.discussionArtists} {topic.discussionArtists} · {copy.submittedWorks} {topic.submissionCount}
          {topic.submissionDeadline ? ` · ${copy.deadline} ${new Date(topic.submissionDeadline).toLocaleString(lang === "ko" ? "ko-KR" : "en")}` : ""}
        </p>
        <p style={{ fontFamily: F, fontSize: 13 }}>{copy.loginHint}</p>
        {!artist && (
          <Link href={`/login?role=artist&redirect=/community/topics/${slug}`} style={{ fontFamily: F, color: colors.textPrimary }}>{copy.login}</Link>
        )}
      </article>

      <section style={{ marginTop: 36 }}>
        <h3 style={{ fontFamily: S, fontSize: 32, fontWeight: 400 }}>{copy.discussions}</h3>
        {posts.length === 0 && <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyPosts}</p>}
        <div style={{ display: "grid", gap: 14 }}>
          {posts.map((post) => (
            <Link key={post.id} href={`/community/posts/${post.id}`} style={{ textDecoration: "none", color: "inherit", borderTop: `1px solid ${colors.border}`, paddingTop: 12 }}>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>
                {post.pinned ? `${copy.pinned} · ` : ""}{post.authorName} · {timeAgo(post.createdAt, lang)} · {postKindLabel(post.kind, lang)}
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
          <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400, marginBottom: 0 }}>{copy.newPost}</h3>
          <select value={kind} onChange={(event) => setKind(event.target.value)} style={fieldStyle} aria-label={copy.write}>
            {ARTIST_POST_KINDS.map((item) => <option key={item} value={item}>{postKindLabel(item, lang)}</option>)}
          </select>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={copy.write} style={fieldStyle} required />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={copy.statement} style={{ ...fieldStyle, minHeight: 120 }} required />
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            readImage(file).then(setImageUrl).catch((reason) => setError(String(reason.message || reason)));
          }} />
          <button type="submit" disabled={busy} style={buttonStyle}>{copy.write}</button>
        </form>
      )}

      <section style={{ marginTop: 40 }}>
        <h3 style={{ fontFamily: S, fontSize: 32, fontWeight: 400 }}>{copy.topicWorks}</h3>
        {submissions.length === 0 && <p style={{ fontFamily: F, color: colors.textMuted }}>{copy.emptyWorks}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
          {submissions.map((work) => (
            <button key={work.id} type="button" onClick={() => setSelected(work)} style={{ textAlign: "left", border: "none", background: "transparent", padding: 0, cursor: "pointer", color: "inherit" }}>
              <img src={work.imageUrl} alt={work.title || ""} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", background: colors.bgSecondary }} />
              <div style={{ fontFamily: F, fontSize: 13, marginTop: 6 }}>{work.title || copy.works}</div>
              <div style={{ fontFamily: F, fontSize: 12, color: colors.textMuted }}>{work.artistName}</div>
            </button>
          ))}
        </div>
        {selected && (
          <div style={{ marginTop: 16, border: `1px solid ${colors.border}`, padding: 16 }}>
            <img src={selected.imageUrl} alt={selected.title || ""} style={{ width: "100%", maxHeight: 420, objectFit: "contain", background: colors.bgSecondary }} />
            <h4 style={{ fontFamily: S, fontSize: 28, marginBottom: 0 }}>{selected.title}</h4>
            <Link href={`/artist/public/${selected.artistPublicId}`} style={{ fontFamily: F, color: colors.textPrimary }}>{selected.artistName}</Link>
            <p style={{ fontFamily: F, fontSize: 14 }}>{[selected.year, selected.medium, selected.dimensions].filter(Boolean).join(" · ")}</p>
            {selected.caption && <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{selected.caption}</p>}
            <p style={{ fontFamily: F, whiteSpace: "pre-wrap" }}>{selected.interpretation}</p>
            {userId === selected.artistUserId && topic.status !== "ARCHIVED" && (
              <button type="button" onClick={() => withdraw(selected.id)} style={{ ...buttonStyle, background: "transparent", color: colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.withdraw}</button>
            )}
          </div>
        )}
      </section>

      {submittable && (
        <form onSubmit={publishWork} style={{ marginTop: 28, display: "grid", gap: 10 }}>
          <h3 style={{ fontFamily: S, fontSize: 28, fontWeight: 400, marginBottom: 0 }}>{copy.submitWork}</h3>
          <p style={{ fontFamily: F, fontSize: 13, color: colors.textSecondary, margin: 0 }}>{copy.rights}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setMode("existing")} style={{ ...buttonStyle, background: mode === "existing" ? "#1A1A1A" : "transparent", color: mode === "existing" ? "#FDFBF7" : colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.chooseExisting}</button>
            <button type="button" onClick={() => setMode("new")} style={{ ...buttonStyle, background: mode === "new" ? "#1A1A1A" : "transparent", color: mode === "new" ? "#FDFBF7" : colors.textPrimary, border: `1px solid ${colors.border}` }}>{copy.registerNew}</button>
          </div>
          {mode === "existing" ? (
            <select value={artworkId} onChange={(event) => setArtworkId(event.target.value)} style={fieldStyle} required>
              <option value="">{copy.chooseExisting}</option>
              {artworks.map((artwork) => <option key={artwork.id} value={artwork.id}>{artwork.title || artwork.id}</option>)}
            </select>
          ) : (
            <>
              <input value={workTitle} onChange={(event) => setWorkTitle(event.target.value)} placeholder={copy.works} style={fieldStyle} required />
              <input value={medium} onChange={(event) => setMedium(event.target.value)} placeholder={copy.medium} style={fieldStyle} />
              <textarea value={caption} onChange={(event) => setCaption(event.target.value)} placeholder={copy.statement} style={{ ...fieldStyle, minHeight: 80 }} />
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" required={!workImage} onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                readImage(file).then(setWorkImage).catch((reason) => setError(String(reason.message || reason)));
              }} />
              <label style={{ fontFamily: F, fontSize: 13 }}>
                <input type="checkbox" checked={inPortfolio} onChange={(event) => setInPortfolio(event.target.checked)} /> {copy.addToPortfolio}
              </label>
            </>
          )}
          <input value={year} onChange={(event) => setYear(event.target.value)} placeholder={copy.year} style={fieldStyle} inputMode="numeric" />
          <input value={dimensions} onChange={(event) => setDimensions(event.target.value)} placeholder={copy.dimensions} style={fieldStyle} />
          <textarea value={interpretation} onChange={(event) => setInterpretation(event.target.value)} placeholder={copy.interpretation} style={{ ...fieldStyle, minHeight: 100 }} required />
          <label style={{ fontFamily: F, fontSize: 13 }}>
            <input type="checkbox" checked={publicConsent} onChange={(event) => setPublicConsent(event.target.checked)} /> {copy.publicConsent}
          </label>
          <button type="submit" disabled={busy} style={buttonStyle}>{copy.submitWork}</button>
        </form>
      )}
      {error && <p style={{ fontFamily: F, color: colors.error }}>{error}</p>}
      {notice && <p style={{ fontFamily: F, color: colors.success }}>{notice}</p>}
    </CommunityChrome>
  );
}
