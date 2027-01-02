import { describe, expect, it } from "vitest";
import { isolatedInstagramFeedAllowed, isolatedPreviewImage, selectInstagramHomeWorks, type InstagramFeedCandidate } from "@/lib/instagram/homeFeed";

function row(partial: Omit<Partial<InstagramFeedCandidate>, "publishedAt"> & { id: string; artistId: string; publishedAt: string }): InstagramFeedCandidate {
  return {
    artistName: partial.artistId,
    status: "PUBLISHED",
    moderation: "OK",
    publishReason: "ARTIST_SELECTED",
    consentedAt: new Date("2026-12-01T00:00:00.000Z"),
    connectionStatus: "ACTIVE",
    permalink: `https://www.instagram.com/p/${partial.id}/`,
    confirmedTitle: null,
    mediaUrlCache: null,
    mediaUrlFetchedAt: null,
    ...partial,
    publishedAt: new Date(partial.publishedAt),
  };
}

describe("instagram home feed", () => {
  it("orders by the original post time and keeps one artist's four selections", () => {
    const cards = selectInstagramHomeWorks([
      row({ id: "older", artistId: "1wh13", publishedAt: "2026-01-01T00:00:00.000Z" }),
      row({ id: "newer", artistId: "1wh13", publishedAt: "2026-06-01T00:00:00.000Z" }),
      row({ id: "mid", artistId: "1wh13", publishedAt: "2026-03-01T00:00:00.000Z" }),
      row({ id: "hidden", artistId: "1wh13", publishedAt: "2026-07-01T00:00:00.000Z", status: "HIDDEN" }),
      row({ id: "latest", artistId: "1wh13", publishedAt: "2026-08-01T00:00:00.000Z" }),
    ]);
    expect(cards.map((card) => card.id)).toEqual(["latest", "newer", "mid", "older"]);
  });

  it("does not let one artist fill the row before another artist's newer work is absent", () => {
    const cards = selectInstagramHomeWorks([
      row({ id: "a1", artistId: "a", publishedAt: "2026-08-04T00:00:00.000Z" }),
      row({ id: "a2", artistId: "a", publishedAt: "2026-08-03T00:00:00.000Z" }),
      row({ id: "a3", artistId: "a", publishedAt: "2026-08-02T00:00:00.000Z" }),
      row({ id: "b1", artistId: "b", publishedAt: "2026-08-01T00:00:00.000Z" }),
    ]);
    expect(cards.map((card) => card.id)).toEqual(["a1", "b1", "a2", "a3"]);
  });

  it("shows a title only when one was confirmed, and never a hashtag list", () => {
    const [card] = selectInstagramHomeWorks([
      row({ id: "titled", artistId: "1wh13", publishedAt: "2026-08-01T00:00:00.000Z", confirmedTitle: "Paper" }),
    ]);
    expect(card.title).toBe("Paper");
    expect(card).not.toHaveProperty("hashtags");
    expect(card).not.toHaveProperty("caption");
  });

  it("stays off the public hosts", () => {
    expect(isolatedInstagramFeedAllowed({ INSTAGRAM_ISOLATED_FEED_PREVIEW: "1", VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isolatedInstagramFeedAllowed({ INSTAGRAM_ISOLATED_FEED_PREVIEW: "1", VERCEL_ENV: "preview" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isolatedInstagramFeedAllowed({ INSTAGRAM_ISOLATED_FEED_PREVIEW: "1" } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(isolatedInstagramFeedAllowed({} as unknown as NodeJS.ProcessEnv)).toBe(false);
  });

  it("refuses a cached file and an expired address", () => {
    const fresh = new Date("2026-12-03T00:00:00.000Z");
    const base = row({
      id: "img",
      artistId: "1wh13",
      publishedAt: "2026-08-01T00:00:00.000Z",
      mediaUrlCache: "https://scontent.cdninstagram.com/v/one.jpg",
      mediaUrlFetchedAt: fresh,
    });
    expect(isolatedPreviewImage(base, new Date("2026-12-03T01:00:00.000Z"))).toContain("cdninstagram.com");
    expect(isolatedPreviewImage({ ...base, mediaUrlFetchedAt: new Date("2026-12-01T00:00:00.000Z") }, fresh)).toBeNull();
    expect(isolatedPreviewImage({ ...base, mediaUrlCache: "https://example.com/one.jpg" }, fresh)).toBeNull();
  });
});
