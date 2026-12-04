"use client";

import { useEffect, useRef } from "react";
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

export default function InstagramEmbedGrid({ posts }: { posts: PublicInstagramEmbed[] }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      ensureEmbedScript();
    };
    if (!("IntersectionObserver" in window)) {
      start();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          start();
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [posts]);

  return (
    <div ref={rootRef} className="ig-embed-grid">
      {posts.map((post) => (
        <article key={post.id} className="ig-embed-card">
          <blockquote
            className="instagram-media"
            data-instgrm-permalink={post.permalink}
            data-instgrm-version="14"
          >
            <a href={post.permalink} target="_blank" rel="noreferrer">
              {post.artistName}
            </a>
          </blockquote>
          <p className="ig-embed-artist">{post.artistName}</p>
        </article>
      ))}
    </div>
  );
}
