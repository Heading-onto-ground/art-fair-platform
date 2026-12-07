import { describe, expect, it } from "vitest";
import { reportReasonLabel } from "@/lib/community/copy";
import { requestedCommunityImages, storeCommunityPostImages, visiblePostImages } from "@/lib/community/postImages";

const PNG = "data:image/png;base64,aaaa";

describe("community post images", () => {
  it("keeps an existing single image visible and caps the list", () => {
    expect(visiblePostImages([], PNG)).toEqual([PNG]);
    expect(visiblePostImages(["https://cdn.example/a.jpg"], null)).toEqual([]);
    expect(visiblePostImages(Array.from({ length: 12 }, () => PNG), null)).toHaveLength(10);
  });

  it("treats a missing image field as no change and rejects an eleventh photo", async () => {
    expect(requestedCommunityImages({ title: "Hello" })).toBeUndefined();
    expect(requestedCommunityImages({ imageUrl: "" })).toEqual([]);
    expect(requestedCommunityImages({ imageUrls: [PNG] })).toEqual([PNG]);
    const tooMany = await storeCommunityPostImages("artist", Array.from({ length: 11 }, () => PNG));
    expect(tooMany).toEqual({ ok: false, error: "too many images" });
    const kept = await storeCommunityPostImages("artist", [PNG], [PNG]);
    expect(kept).toEqual({ ok: true, urls: [PNG] });
  });

  it("names report reasons in the viewer's language", () => {
    expect(reportReasonLabel("spam", "ko")).toBe("스팸 및 광고");
    expect(reportReasonLabel("harassment", "ja")).toBe("嫌がらせ");
    expect(reportReasonLabel("copyright", "zh-Hant")).toBe("版權侵害");
    expect(reportReasonLabel("other", "fr")).toBe("Autre");
    expect(reportReasonLabel("spam", "en")).toBe("Spam and advertising");
  });
});
