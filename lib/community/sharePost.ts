export function communityPostShareUrl(origin: string, postId: string): string {
  return `${origin.replace(/\/$/, "")}/community/posts/${encodeURIComponent(postId)}`;
}

export async function shareCommunityPost(
  input: { origin: string; postId: string; title: string },
  tools: {
    share?: (data: { title: string; url: string }) => Promise<void>;
    copy: (url: string) => Promise<void>;
  },
): Promise<"shared" | "copied" | "cancelled"> {
  const url = communityPostShareUrl(input.origin, input.postId);
  if (tools.share) {
    try {
      await tools.share({ title: input.title, url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  await tools.copy(url);
  return "copied";
}

export function shareCommunityPostInBrowser(postId: string, title: string) {
  const share = typeof navigator.share === "function"
    ? (data: { title: string; url: string }) => navigator.share(data)
    : undefined;
  return shareCommunityPost(
    { origin: window.location.origin, postId, title },
    { share, copy: (url) => navigator.clipboard.writeText(url) },
  );
}
