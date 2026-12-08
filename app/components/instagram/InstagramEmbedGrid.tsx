"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { PublicInstagramEmbed } from "@/lib/instagram/publicEmbeds";
import { galleryRoomIndex, galleryRoomSrc, galleryRows } from "@/lib/gallery/rooms";
import "./embed-grid.css";

const EMBED_ROW_WIDTH = 1092;
const EMBED_FRAME_WIDTH = 340;
const EMBED_FRAME_HEIGHT = 960;

function instagramEmbedSrc(permalink: string) {
  const url = new URL(permalink);
  const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  return `https://www.instagram.com${path}embed/?cr=1&v=14&wp=${EMBED_FRAME_WIDTH}`;
}

function readEmbedHeight(data: unknown) {
  if (!data || typeof data !== "object") return null;
  const height = (data as { details?: { height?: unknown } }).details?.height;
  return typeof height === "number" && height >= 200 ? Math.ceil(height) : null;
}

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
      <iframe
        className="ig-embed-frame"
        src={instagramEmbedSrc(post.permalink)}
        title={post.artistName}
        width={EMBED_FRAME_WIDTH}
        height={EMBED_FRAME_HEIGHT}
        allowFullScreen
      />
      <p className="ig-embed-caption">{post.artistName}</p>
    </article>
  );
}

export default function InstagramEmbedGrid({ posts }: { posts: PublicInstagramEmbed[] }) {
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!/^https:\/\/([\w-]+\.)*instagram\.com$/.test(event.origin)) return;
      let payload: unknown = event.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      const height = readEmbedHeight(payload);
      if (!height) return;
      document.querySelectorAll<HTMLIFrameElement>("iframe.ig-embed-frame").forEach((frame) => {
        if (frame.contentWindow !== event.source) return;
        const fitted = height + 32;
        frame.style.height = `${fitted}px`;
        frame.height = String(fitted);
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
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
