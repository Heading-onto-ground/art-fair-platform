import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  clampShareText,
  communityPostShareImagePath,
  isAllowedShareImageHost,
  pickShareImage,
  safeShareImageRedirectUrl,
  shareCardImageUrl,
  shareableImageUrl,
} from "@/lib/sharePreview";

describe("share preview helpers", () => {
  it("keeps first-party https and site paths, and rejects data, Instagram, and arbitrary hosts", () => {
    expect(shareableImageUrl("https://rob-roleofbridge.com/api/public-artwork/abc/image")).toContain(
      "/api/public-artwork/abc/image"
    );
    expect(shareableImageUrl("/api/og/card?title=ROB")).toContain("/api/og/card?title=ROB");
    expect(shareableImageUrl("https://abc.public.blob.vercel-storage.com/x.jpg")).toContain(
      "public.blob.vercel-storage.com"
    );
    expect(shareableImageUrl("data:image/png;base64,aaa")).toBeUndefined();
    expect(shareableImageUrl("https://scontent.cdninstagram.com/v/t51.jpg")).toBeUndefined();
    expect(shareableImageUrl("https://cdninstagram.com/x.jpg")).toBeUndefined();
    expect(shareableImageUrl("http://example.com/a.jpg")).toBeUndefined();
    expect(shareableImageUrl("https://evil.example/a.jpg")).toBeUndefined();
    expect(shareableImageUrl("https://127.0.0.1/a.jpg")).toBeUndefined();
    expect(shareableImageUrl("https://169.254.169.254/latest/meta-data/")).toBeUndefined();
  });

  it("only redirects image APIs to first-party https hosts", () => {
    expect(safeShareImageRedirectUrl("https://rob-roleofbridge.com/x.jpg")).toContain(
      "rob-roleofbridge.com"
    );
    expect(safeShareImageRedirectUrl("https://evil.example/x.jpg")).toBeNull();
    expect(safeShareImageRedirectUrl("/api/og/card?title=ROB")).toContain(
      "/api/og/card?title=ROB"
    );
    expect(safeShareImageRedirectUrl("data:image/png;base64,aaa")).toBeNull();
    expect(isAllowedShareImageHost("rob-roleofbridge.com")).toBe(true);
    expect(isAllowedShareImageHost("evil.example")).toBe(false);
    expect(isAllowedShareImageHost("127.0.0.1")).toBe(false);
  });

  it("falls back to a generated share card when no public image exists", () => {
    const picked = pickShareImage({
      candidates: ["data:image/png;base64,aaa", "https://cdninstagram.com/x.jpg", "https://evil.example/x.jpg"],
      fallbackCard: { title: "Nest and chair", subtitle: "1wh13 · Artist", eyebrow: "Community" },
      alt: "Nest and chair",
    });
    expect(picked.generated).toBe(true);
    expect(picked.url).toContain("/api/og/card?");
    expect(picked.url).toContain("title=Nest");
  });

  it("builds community post share image URLs on the ROB domain", () => {
    expect(communityPostShareImagePath("cmxruu2tb000008l84soxjeeb")).toContain(
      "/api/og/community-post/cmxruu2tb000008l84soxjeeb"
    );
    expect(shareCardImageUrl({ title: "ROB" })).toContain("/api/og/card?");
    expect(clampShareText("a".repeat(200), 20)?.endsWith("…")).toBe(true);
  });

  it("adds generateMetadata to the shared community post route", () => {
    const source = readFileSync(path.join(process.cwd(), "app/community/posts/[id]/page.tsx"), "utf8");
    expect(source).toContain("generateMetadata");
    expect(source).toContain("communityPostShareImagePath");
    expect(source).toContain("loadPublicSharePost");
  });

  it("keeps pageMetadata wired for absolute https images with size and alt", () => {
    const source = readFileSync(path.join(process.cwd(), "lib/seo.ts"), "utf8");
    expect(source).toContain("imageAlt");
    expect(source).toContain("imageWidth");
    expect(source).toContain("imageHeight");
    expect(source).toContain('rawImage.startsWith("/")');
  });

  it("guards public image routes with safeShareImageRedirectUrl", () => {
    for (const file of [
      "app/api/public-artwork/[id]/image/route.ts",
      "app/api/public-community-post/[id]/image/route.ts",
      "app/api/open-calls/[id]/poster-image/route.ts",
      "app/api/public-gallery/[userId]/image/route.ts",
    ]) {
      const source = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source).toContain("safeShareImageRedirectUrl");
      expect(source).not.toMatch(/NextResponse\.redirect\(value/);
    }
  });
});
