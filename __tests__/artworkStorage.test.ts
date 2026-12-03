import { describe, expect, it } from "vitest";
import { isDirectlyFetchableImageUrl, releasedImageUrl, storeArtworkImage } from "@/lib/artworkStorage";

const PNG = "data:image/png;base64,aaaa";

describe("private image storage", () => {
  it("keeps a private image as data and refuses a public address", async () => {
    const stored = await storeArtworkImage("artist-1", PNG, { disclosure: "private" });
    expect(stored).toEqual({ ok: true, url: PNG });
    expect(isDirectlyFetchableImageUrl(stored.ok ? stored.url : "")).toBe(false);

    const leaked = await storeArtworkImage("artist-1", "https://blob.example/private.png", { disclosure: "private" });
    expect(leaked).toEqual({ ok: false, error: "private image cannot use a public address" });
  });

  it("does not repeat a public address for a private file", () => {
    expect(releasedImageUrl("https://blob.example/private.png", false)).toBeNull();
    expect(releasedImageUrl(PNG, false)).toBe(PNG);
    expect(releasedImageUrl("https://blob.example/public.png", true)).toBe("https://blob.example/public.png");
  });

  it("allows a public work to keep an existing object address", async () => {
    const stored = await storeArtworkImage("artist-1", "https://blob.example/public.png", { disclosure: "public" });
    expect(stored).toEqual({ ok: true, url: "https://blob.example/public.png" });
  });
});
