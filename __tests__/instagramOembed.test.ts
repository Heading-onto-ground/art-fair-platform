import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { fetchOfficialEmbed, parseArtistPermalink } from "@/lib/instagram/oembed";

describe("artist permalink registration", () => {
  it("keeps a post or reel and drops profiles, stories, and other sites", () => {
    expect(parseArtistPermalink("https://www.instagram.com/p/Abc123_-/?img_index=1")).toEqual({
      url: "https://www.instagram.com/p/Abc123_-/",
      kind: "post",
    });
    expect(parseArtistPermalink("https://instagram.com/reel/Zz9/")).toEqual({
      url: "https://www.instagram.com/reel/Zz9/",
      kind: "reel",
    });
    expect(parseArtistPermalink("https://www.instagram.com/1wh13/")).toBeNull();
    expect(parseArtistPermalink("https://www.instagram.com/stories/1wh13/1/")).toBeNull();
    expect(parseArtistPermalink("https://example.com/p/Abc123")).toBeNull();
  });

  it("rejects an embed response that is missing the official markup", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ html: "<div>plain</div>", type: "rich" }), { status: 200 }));
    const result = await fetchOfficialEmbed("https://www.instagram.com/p/Abc/", fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(false);
  });

  it("does not persist an official embed or accept a logged-out caller in the route", () => {
    const source = readFileSync(path.join(process.cwd(), "app/api/instagram/oembed/route.ts"), "utf8");
    expect(source).toContain("requireArtistProfile");
    expect(source).not.toContain("prisma");
    expect(source).not.toContain("InstagramMedia");
    expect(source).not.toContain("mediaUrlCache");
  });
});
