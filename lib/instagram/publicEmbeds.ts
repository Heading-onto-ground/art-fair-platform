export type PublicInstagramPost = {
  id: string;
  permalink: string;
  artistName: string;
  publishedAt: string;
};

export type PublicInstagramEmbed = PublicInstagramPost & {
  image: { src: string; width: number; height: number };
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

function post(code: string, width: number, height: number): PublicInstagramEmbed {
  return {
    id: code,
    permalink: `https://www.instagram.com/reel/${code}/`,
    artistName: "1wh13",
    publishedAt: instagramShortcodePublishedAt(code).toISOString(),
    image: { src: `/artworks/1wh13/${code}.jpg`, width, height },
  };
}

/**
 * The three 1wh13 works on the public homepage, left to right.
 * Stills were supplied by the artist. The card links to the reel and does not embed it.
 */
const SELECTED: PublicInstagramEmbed[] = [
  post("Dgzo5gDpms7", 732, 1024),
  post("DgzuX5HpvZn", 1024, 816),
  post("DgzwHIGJyyR", 832, 1024),
];

export function publishedInstagramEmbeds(): PublicInstagramEmbed[] {
  return [...SELECTED];
}
