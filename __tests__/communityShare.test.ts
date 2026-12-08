import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { communityPostShareUrl, shareCommunityPost } from "@/lib/community/sharePost";

describe("community post share", () => {
  it("builds the same public link for every post", () => {
    expect(communityPostShareUrl("https://rob-roleofbridge.com/", "post 1")).toBe(
      "https://rob-roleofbridge.com/community/posts/post%201",
    );
  });

  it("uses the device share sheet when it is available", async () => {
    const share = vi.fn(async () => {});
    const copy = vi.fn(async () => {});
    await expect(shareCommunityPost({ origin: "https://rob-roleofbridge.com", postId: "abc", title: "글" }, { share, copy })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "글", url: "https://rob-roleofbridge.com/community/posts/abc" });
    expect(copy).not.toHaveBeenCalled();
  });

  it("does not copy the link when sharing is cancelled", async () => {
    const copy = vi.fn(async () => {});
    const share = vi.fn(async () => {
      throw Object.assign(new Error("cancelled"), { name: "AbortError" });
    });
    await expect(shareCommunityPost({ origin: "https://rob-roleofbridge.com", postId: "abc", title: "글" }, { share, copy })).resolves.toBe("cancelled");
    expect(copy).not.toHaveBeenCalled();
  });

  it("copies the link when the device has no share sheet", async () => {
    const copy = vi.fn(async () => {});
    await expect(shareCommunityPost({ origin: "https://rob-roleofbridge.com", postId: "abc", title: "글" }, { copy })).resolves.toBe("copied");
    expect(copy).toHaveBeenCalledWith("https://rob-roleofbridge.com/community/posts/abc");
  });

  it("shows a share button on the list and on the post for every author", () => {
    const shell = readFileSync("app/components/community/BoardShell.tsx", "utf8");
    const screen = readFileSync("app/components/community/PostScreen.tsx", "utf8");
    expect(shell).toContain("copy.share");
    expect(shell).toContain("shareCommunityPostInBrowser(post.id, post.title)");
    expect(screen).toContain("copy.share");
    expect(screen).toContain("shareCommunityPostInBrowser");
    expect(screen.indexOf("shareCommunityPostInBrowser")).toBeLessThan(screen.indexOf("mine"));
  });
});
