import { describe, expect, it } from "vitest";
import { resolveGalleryMedia } from "@/lib/gallery/mediaResolver";
import { previewWallAndGrid } from "@/lib/gallery/localPreviewArtworks";

const dev = { production: false, nativeInstagram: false };
const prod = { production: true, nativeInstagram: false };

describe("gallery media resolver", () => {
  it("hides a private direct work and a portfolio work that was not selected", () => {
    expect(resolveGalleryMedia({ source: "ROB_DIRECT_ARTWORK", isPublic: false, imageAvailable: true }, dev).render).toBe("HIDDEN");
    expect(
      resolveGalleryMedia(
        { source: "ROB_PORTFOLIO_ARTWORK", isPublic: true, inPortfolio: false, imageAvailable: true },
        dev,
      ).render,
    ).toBe("HIDDEN");
  });

  it("shows a public portfolio image on the portfolio surface and keeps it out of the recent-work feed", () => {
    const decision = resolveGalleryMedia(
      { source: "ROB_PORTFOLIO_ARTWORK", isPublic: true, inPortfolio: true, imageAvailable: true },
      dev,
    );
    expect(decision).toEqual({ render: "NATIVE_ARTWORK_CARD", feedEligible: false });
  });

  it("keeps an Instagram post on the official embed while the native gate is off", () => {
    const decision = resolveGalleryMedia(
      {
        source: "AUTHORIZED_INSTAGRAM_IMAGE",
        publicConsent: true,
        nativeCardConsent: true,
        connectionActive: true,
        imageAvailable: true,
        permalink: "https://www.instagram.com/p/Dge8dMcB-Vt/",
      },
      dev,
    );
    expect(decision).toEqual({ render: "OFFICIAL_EMBED", feedEligible: true });
  });

  it("hides a post when consent is withdrawn or the post is deleted", () => {
    expect(
      resolveGalleryMedia(
        { source: "OFFICIAL_INSTAGRAM_EMBED", publicConsent: false, connectionActive: true, permalink: "https://www.instagram.com/p/example/" },
        dev,
      ).render,
    ).toBe("HIDDEN");
    expect(
      resolveGalleryMedia(
        { source: "AUTHORIZED_INSTAGRAM_IMAGE", deleted: true, permalink: "https://www.instagram.com/p/example/", publicConsent: true },
        dev,
      ).render,
    ).toBe("HIDDEN");
  });

  it("falls back to the embed when an image url is expired", () => {
    const decision = resolveGalleryMedia(
      {
        source: "AUTHORIZED_INSTAGRAM_VIDEO_THUMBNAIL",
        expired: true,
        publicConsent: true,
        connectionActive: true,
        permalink: "https://www.instagram.com/reel/example/",
      },
      { production: false, nativeInstagram: true },
    );
    expect(decision.render).toBe("SAFE_FALLBACK");
  });

  it("blocks local preview artworks in production and on the live feed", () => {
    expect(
      resolveGalleryMedia({ source: "LOCAL_PREVIEW_ARTWORK", imageAvailable: true }, prod),
    ).toEqual({ render: "HIDDEN", feedEligible: false });
    expect(
      resolveGalleryMedia({ source: "LOCAL_PREVIEW_ARTWORK", imageAvailable: true }, dev).feedEligible,
    ).toBe(false);
  });

  it("places one, three, six, nine, and ten works without inventing extra slots", () => {
    for (const count of [1, 3, 6, 9, 10]) {
      const works = Array.from({ length: count }, (_, index) => index);
      const layout = previewWallAndGrid(works);
      expect(layout.walls).toHaveLength(Math.min(3, count));
      expect(layout.grid).toHaveLength(count);
    }
  });
});
