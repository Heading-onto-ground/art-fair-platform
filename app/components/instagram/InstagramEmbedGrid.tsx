"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { PublicInstagramEmbed } from "@/lib/instagram/publicEmbeds";
import { galleryRoomIndex, galleryRoomSrc, galleryRows } from "@/lib/gallery/rooms";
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

const EMBED_ROW_WIDTH = 1092;

function FitRow({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    const grid = node?.querySelector<HTMLElement>(".ig-embed-grid");
    if (!node || !grid) return;
    const fit = () => {
      const available = node.clientWidth;
      const scale = available > 0 && available < EMBED_ROW_WIDTH - 1 ? available / EMBED_ROW_WIDTH : 1;
      grid.style.transform = scale < 1 ? `scale(${scale})` : "";
      node.style.height = scale < 1 ? `${Math.ceil(grid.offsetHeight * scale)}px` : "";
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(grid);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  return (
    <div className="ig-embed-scale" ref={ref}>
      <div className="ig-embed-grid">{children}</div>
    </div>
  );
}

function EmbedCard({ post }: { post: PublicInstagramEmbed }) {
  return (
    <article
      className="ig-embed-card"
      data-room={galleryRoomIndex(post.id)}
      style={{ ["--room" as string]: `url("${galleryRoomSrc(post.id)}")` }}
    >
      <blockquote
        className="instagram-media"
        data-instgrm-permalink={post.permalink}
        data-instgrm-version="14"
      >
        <a href={post.permalink} target="_blank" rel="noreferrer">
          {post.artistName}
        </a>
      </blockquote>
      <p className="ig-embed-caption">{post.artistName}</p>
    </article>
  );
}

export default function InstagramEmbedGrid({ posts }: { posts: PublicInstagramEmbed[] }) {
  useEffect(() => {
    ensureEmbedScript();
    const timers = [300, 1200, 3000, 7000].map((delay) => window.setTimeout(processEmbeds, delay));
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [posts]);

  return (
    <div className="gallery-rows">
      {galleryRows(posts, 3).map((row) => (
        <section className="gallery-hall" key={row[0].id}>
          <FitRow>
            {row.map((post) => (
              <EmbedCard key={post.id} post={post} />
            ))}
          </FitRow>
        </section>
      ))}
    </div>
  );
}
