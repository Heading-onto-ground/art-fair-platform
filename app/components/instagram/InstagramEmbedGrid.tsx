"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicInstagramEmbed } from "@/lib/instagram/publicEmbeds";
import "./embed-grid.css";

type EmbedWindow = Window & { instgrm?: { Embeds?: { process?: () => void } } };

function processEmbeds() {
  (window as EmbedWindow).instgrm?.Embeds?.process?.();
}

function ensureEmbedScript() {
  const existing = document.querySelector("script[data-instagram-embed]");
  if (existing) {
    processEmbeds();
    return;
  }
  const script = document.createElement("script");
  script.src = "https://www.instagram.com/embed.js";
  script.async = true;
  script.dataset.instagramEmbed = "1";
  script.onload = () => processEmbeds();
  document.body.appendChild(script);
}

function roomFor(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash + id.charCodeAt(index) * (index + 1)) % 9;
  }
  return String(hash);
}

function EmbedCard({ post }: { post: PublicInstagramEmbed }) {
  const ref = useRef<HTMLElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setShow(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShow(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (show) ensureEmbedScript();
  }, [show]);

  return (
    <article ref={ref} className="ig-embed-card" data-room={roomFor(post.id)}>
      {show ? (
        <blockquote
          className="instagram-media"
          data-instgrm-permalink={post.permalink}
          data-instgrm-version="14"
        >
          <a href={post.permalink} target="_blank" rel="noreferrer">
            {post.artistName}
          </a>
        </blockquote>
      ) : (
        <a className="ig-embed-wait" href={post.permalink} target="_blank" rel="noreferrer">
          {post.artistName}
        </a>
      )}
      <p className="ig-embed-caption">{post.artistName}</p>
    </article>
  );
}

export default function InstagramEmbedGrid({ posts }: { posts: PublicInstagramEmbed[] }) {
  return (
    <div className="ig-embed-grid">
      {posts.map((post) => (
        <EmbedCard key={post.id} post={post} />
      ))}
    </div>
  );
}
