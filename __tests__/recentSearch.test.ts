import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { searchRecentPosts, type SearchablePost } from "@/lib/instagram/recentSearch";

function post(partial: Partial<SearchablePost> & Pick<SearchablePost, "id">): SearchablePost {
  return {
    permalink: `https://www.instagram.com/p/${partial.id}/`,
    artistName: "1wh13",
    publishedAt: "2026-01-01T00:00:00.000Z",
    caption: "",
    hashtags: [],
    publicConsent: true,
    connectionActive: true,
    ...partial,
  };
}

describe("recent post search", () => {
  it("lists the four approved posts by stored publish time when the query is empty", () => {
    const found = searchRecentPosts("");
    expect(found.map((item) => item.id)).toEqual([
      "Dge8dMcB-Vt",
      "DcDjpvFpPs4",
      "DbQbvHnpD-d",
      "DXWuPkzCerp",
    ]);
    expect(found.every((item) => item.hashtags.length === 0)).toBe(true);
  });

  it("matches the artist name and caption words without using a hashtag", () => {
    expect(searchRecentPosts("1WH13").map((item) => item.id)).toEqual([
      "Dge8dMcB-Vt",
      "DcDjpvFpPs4",
      "DbQbvHnpD-d",
      "DXWuPkzCerp",
    ]);
    expect(searchRecentPosts("TREE").map((item) => item.id)).toEqual(["DcDjpvFpPs4"]);
    expect(searchRecentPosts("minimum space").map((item) => item.id)).toEqual(["DbQbvHnpD-d"]);
    expect(searchRecentPosts("muhammad ali").map((item) => item.id)).toEqual(["DXWuPkzCerp"]);
  });

  it("does not treat a caption word as a hashtag", () => {
    expect(searchRecentPosts("#tree")).toEqual([]);
    expect(searchRecentPosts("#painting")).toEqual([]);
    expect(searchRecentPosts("#그림")).toEqual([]);
    expect(searchRecentPosts("없는해시태그")).toEqual([]);
  });

  it("keeps the newer id first when two posts share a publish time", () => {
    const same = "2026-06-01T00:00:00.000Z";
    const found = searchRecentPosts("", [
      post({ id: "a", publishedAt: same, caption: "shared" }),
      post({ id: "b", publishedAt: same, caption: "shared" }),
    ]);
    expect(found.map((item) => item.id)).toEqual(["b", "a"]);
  });

  it("hides posts without consent and posts from a disconnected account", () => {
    const rows = [
      post({ id: "open", caption: "visible tree" }),
      post({ id: "private", caption: "visible tree", publicConsent: false }),
      post({ id: "gone", caption: "visible tree", connectionActive: false }),
    ];
    expect(searchRecentPosts("tree", rows).map((item) => item.id)).toEqual(["open"]);
    expect(searchRecentPosts("", rows).map((item) => item.id)).toEqual(["open"]);
  });

  it("matches a stored Korean or English hashtag only through the hashtag field", () => {
    const rows = [
      post({ id: "ko", hashtags: ["서울"], caption: "no tag word" }),
      post({ id: "en", hashtags: ["painting"], caption: "untitled" }),
    ];
    expect(searchRecentPosts("#서울", rows).map((item) => item.id)).toEqual(["ko"]);
    expect(searchRecentPosts("#PAINTING", rows).map((item) => item.id)).toEqual(["en"]);
    expect(searchRecentPosts("#없는태그", rows)).toEqual([]);
  });

  it("stays independent of the home embed list and does not rank by likes", () => {
    const source = readFileSync(resolve(__dirname, "../lib/instagram/recentSearch.ts"), "utf8");
    const home = readFileSync(resolve(__dirname, "../lib/instagram/publicEmbeds.ts"), "utf8");
    expect(source).not.toContain("publishedInstagramEmbeds");
    expect(source).not.toContain("likeCount");
    expect(source).not.toContain("importedAt");
    expect(home).not.toContain("searchRecentPosts");
    expect(source).not.toContain("DaE1X_3mUbH");
  });
});
