"use client";

import { useEffect, useRef } from "react";

function officialEmbed(src: string): boolean {
  try {
    const url = new URL(src);
    return url.protocol === "https:" && url.hostname === "www.instagram.com" && url.pathname.includes("/embed/");
  } catch {
    return false;
  }
}

function readEmbedHeight(data: unknown) {
  if (!data || typeof data !== "object") return null;
  const height = (data as { details?: { height?: unknown } }).details?.height;
  return typeof height === "number" && height >= 200 ? Math.ceil(height) : null;
}

/** One official Instagram embed inside Selected Works. It does not load a copied image. */
export default function InstagramPortfolioEmbed({ embedUrl, title }: { embedUrl: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!/^https:\/\/([\w-]+\.)*instagram\.com$/.test(event.origin)) return;
      if (event.source !== frame.current?.contentWindow) return;
      let payload: unknown = event.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      const height = readEmbedHeight(payload);
      if (!height || !frame.current) return;
      const fitted = height + 32;
      frame.current.style.height = `${fitted}px`;
      frame.current.height = String(fitted);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [embedUrl]);

  if (!officialEmbed(embedUrl)) return null;
  return (
    <iframe
      ref={frame}
      className="ig-embed-frame"
      src={embedUrl}
      title={title}
      width={340}
      height={780}
      allowFullScreen
    />
  );
}
