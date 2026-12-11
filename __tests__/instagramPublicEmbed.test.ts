import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { instagramShortcodePublishedAt, publishedInstagramEmbeds } from "@/lib/instagram/publicEmbeds";

const root = resolve(__dirname, "..");

describe("public Instagram embeds", () => {
  it("publishes the three selected 1wh13 posts from left to right", () => {
    const posts = publishedInstagramEmbeds();
    expect(posts.map((post) => post.permalink)).toEqual([
      "https://www.instagram.com/reel/Dgzo5gDpms7/",
      "https://www.instagram.com/reel/DgzuX5HpvZn/",
      "https://www.instagram.com/reel/DgzwHIGJyyR/",
    ]);
    expect(posts.every((post) => post.artistName === "1wh13")).toBe(true);
    expect(posts.some((post) => post.permalink.includes("DaE1X_3mUbH"))).toBe(false);
    expect(posts.some((post) => post.permalink.includes("Dge8dMcB-Vt"))).toBe(false);
  });

  it("reads the post time from the public shortcode", () => {
    const newer = instagramShortcodePublishedAt("Dge8dMcB-Vt");
    const older = instagramShortcodePublishedAt("DXWuPkzCerp");
    expect(newer.getTime()).toBeGreaterThan(older.getTime());
    expect(newer.toISOString().startsWith("2026-12-03")).toBe(true);
  });

  it("uses the official embed and does not store a media file", () => {
    const view = readFileSync(resolve(root, "app/components/instagram/InstagramEmbedGrid.tsx"), "utf8");
    const source = readFileSync(resolve(root, "lib/instagram/publicEmbeds.ts"), "utf8");
    const home = readFileSync(resolve(root, "lib/home/loadArtworkHome.ts"), "utf8");
    expect(view).toContain("https://www.instagram.com");
    expect(view).toContain("embed/?cr=1&v=14&wp=");
    expect(view).toContain("EMBED_FRAME_WIDTH = 340");
    expect(view).not.toContain("data-instgrm-captioned");
    expect(view).not.toContain("embed.js");
    expect(view).not.toContain("cdninstagram");
    expect(view).not.toContain("mediaUrlCache");
    expect(view).not.toContain("hideplay");
    expect(source).not.toContain("cdninstagram");
    expect(source).not.toContain("prisma");
    expect(source).not.toContain("/artworks/1wh13/");
    for (const name of ["Dgzo5gDpms7.jpg", "DgzuX5HpvZn.jpg", "DgzwHIGJyyR.jpg"]) {
      expect(readFileSync(resolve(root, `public/artworks/1wh13/${name}`)).byteLength).toBeGreaterThan(1000);
    }
    expect(home).toContain("return []");
    expect(home).not.toContain("instagram");
    const page = readFileSync(resolve(root, "app/components/home/ArtworkFirstHome.tsx"), "utf8");
    const now = readFileSync(resolve(root, "app/components/NowFeed.tsx"), "utf8");
    expect(page).toContain("InstagramEmbedGrid");
    expect(page).not.toContain("ArtworkStillGrid");
    expect(page).not.toContain("/api/public-artwork/");
    expect(now).toContain("InstagramEmbedGrid");
    expect(now).not.toContain("ArtworkStillGrid");
    const css = readFileSync(resolve(root, "app/components/instagram/embed-grid.css"), "utf8");
    expect(view).toContain("galleryRows(posts, 3)");
    expect(css).toContain("flex: 0 0 340px");
    expect(css).toContain("min-width: 326px");
    expect(css).toContain("transform: scale(calc((100vw - 40px) / 1092))");
    expect(css).toContain("gallery-desktop-white-cube.webp");
    expect(css).not.toContain("ig-artwork");
    expect(css).not.toContain("container-type");
    expect(css).not.toContain("min-height: 480px");
    expect(css).not.toContain("flex-basis: 100%");
    expect(css).not.toContain("min-width: 0");
    expect(css).not.toContain("rotateY");
  });
});
