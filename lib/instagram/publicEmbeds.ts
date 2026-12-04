export type PublicInstagramEmbed = {
  id: string;
  permalink: string;
  artistName: string;
  publishedAt: string;
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INSTAGRAM_EPOCH_MS = BigInt("1314220021721");

/** Post time encoded in a public Instagram shortcode. This does not fetch or store the media file. */
export function instagramShortcodePublishedAt(code: string): Date {
  let id = BigInt(0);
  for (const char of code) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("invalid shortcode");
    id = id * BigInt(64) + BigInt(index);
  }
  return new Date(Number((id >> BigInt(23)) + INSTAGRAM_EPOCH_MS));
}

function post(kind: "p" | "reel", code: string): PublicInstagramEmbed {
  return {
    id: code,
    permalink: `https://www.instagram.com/${kind}/${code}/`,
    artistName: "1wh13",
    publishedAt: instagramShortcodePublishedAt(code).toISOString(),
  };
}

/**
 * The four posts 1wh13 selected. Official embed only; the carousel is not part of this set.
 * Caption hiding is the oEmbed hidecaption result: the blockquote omits data-instgrm-captioned.
 * No media file and no Graph API request are stored here.
 */
const SELECTED: PublicInstagramEmbed[] = [
  post("p", "Dge8dMcB-Vt"),
  post("reel", "DcDjpvFpPs4"),
  post("reel", "DbQbvHnpD-d"),
  post("reel", "DXWuPkzCerp"),
];

export function publishedInstagramEmbeds(): PublicInstagramEmbed[] {
  return [...SELECTED].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0));
}
