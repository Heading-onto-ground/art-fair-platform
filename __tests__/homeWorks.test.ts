import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { selectHomeWorks } from "@/lib/home/selectHomeWorks";

const root = resolve(__dirname, "..");

function work(id: string, artistId: string) {
  return { id, artistId };
}

describe("home artwork selection", () => {
  it("returns nothing when there is no public work", () => {
    expect(selectHomeWorks([])).toEqual({ hero: null, rest: [] });
  });

  it("shows a single public work without inventing more", () => {
    expect(selectHomeWorks([work("a", "artist-a")])).toEqual({
      hero: work("a", "artist-a"),
      rest: [],
    });
  });

  it("keeps the newest work large and continues with other artists", () => {
    const selected = selectHomeWorks([
      work("new-a", "artist-a"),
      work("older-a", "artist-a"),
      work("b", "artist-b"),
      work("c", "artist-c"),
    ]);
    expect(selected.hero).toEqual(work("new-a", "artist-a"));
    expect(selected.rest.map((item) => item.id)).toEqual(["b", "c"]);
  });

  it("does not repeat one artist when that artist has many works", () => {
    const selected = selectHomeWorks([
      work("1", "artist-a"),
      work("2", "artist-a"),
      work("3", "artist-a"),
    ]);
    expect(selected.rest).toEqual([]);
  });
});

describe("artwork discovery policy", () => {
  it("keeps the public feed chronological and separate from the home", () => {
    const feed = readFileSync(resolve(root, "app/api/artworks/feed/route.ts"), "utf8");
    const home = readFileSync(resolve(root, "lib/home/loadArtworkHome.ts"), "utf8");
    const page = readFileSync(resolve(root, "app/page.tsx"), "utf8");
    const view = readFileSync(resolve(root, "app/components/home/ArtworkFirstHome.tsx"), "utf8");
    expect(feed).toContain("isPublic: true");
    expect(feed).toContain('orderBy: { createdAt: "desc" }');
    expect(feed).not.toContain("trustScore");
    expect(feed).not.toContain("likeCount");
    expect(home).toContain("isPublic: true");
    expect(home).toContain('orderBy: { createdAt: "desc" }');
    expect(home).not.toContain("instagram");
    expect(home).not.toContain("trustScore");
    expect(page).toContain("ArtworkFirstHome");
    expect(page).not.toContain("HistoryHome");
    expect(view).toContain('href={href("/now")}');
    expect(view).not.toContain("참여");
    expect(view).not.toContain("af-masthead");
    expect(view).not.toContain("ArtistSearch");
    expect(view).not.toContain("Role of Bridge");
    expect(view.indexOf('id="latest-works"')).toBeLessThan(view.indexOf('id="community"'));
    expect(view.indexOf('id="community"')).toBeLessThan(view.indexOf('id="open-calls"'));
    expect(view.indexOf('id="open-calls"')).toBeLessThan(view.indexOf('id="exhibitions"'));
    expect(view).not.toContain("<span>01</span>");
    expect(view).not.toContain('id="advancement"');
    const nav = readFileSync(resolve(root, "app/components/ArtistBottomNav.tsx"), "utf8");
    const top = readFileSync(resolve(root, "app/components/TopBar.tsx"), "utf8");
    const directory = readFileSync(resolve(root, "app/discover/page.tsx"), "utf8");
    expect(nav).toContain('publicHref("/now")');
    expect(top).toContain('path: "/now", label: navText("Discover"');
    expect(top).toContain('path: "/community", label: navText("Community"');
    expect(top).toContain('path: "/open-calls", label: navText("Open Calls"');
    expect(top).toContain("header-search");
    expect(top).toContain("ArtistSearch");
    const search = readFileSync(resolve(root, "app/components/home/ArtistSearch.tsx"), "utf8");
    expect(search).toContain("/api/history/search");
    expect(top).not.toContain("navCopy.navExplore");
    expect(top).not.toContain("navCopy.navMore");
    expect(directory).toContain("exhibitions.length");
    expect(feed).not.toContain("exhibitions.length");
  });
});
