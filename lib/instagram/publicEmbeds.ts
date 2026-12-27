export type PublicInstagramPost = {
  id: string;
  permalink: string;
  artistName: string;
  publishedAt: string;
};

export type PublicInstagramEmbed = PublicInstagramPost;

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

function post(code: string): PublicInstagramPost {
  return {
    id: code,
    permalink: `https://www.instagram.com/reel/${code}/`,
    artistName: "1wh13",
    publishedAt: instagramShortcodePublishedAt(code).toISOString(),
  };
}

/**
 * The three 1wh13 posts on the public homepage, left to right.
 * Official embed only. No media file and no Graph API request are stored here.
 */
const SELECTED: PublicInstagramPost[] = [
  post("Dgzo5gDpms7"),
  post("DgzuX5HpvZn"),
  post("DgzwHIGJyyR"),
];

export function publishedInstagramEmbeds(): PublicInstagramPost[] {
  return [...SELECTED];
}
