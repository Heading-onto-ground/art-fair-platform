import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

const V6 = "C:/Users/USER/Documents/art-fair-platform-v6";
const TEST_HOST_MARK = "ep-delicate-heart-bio6k475";

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!value || value === "[SENSITIVE]") continue;
    if (!process.env[key]) process.env[key] = value;
  }
}

delete process.env.DATABASE_URL;
delete process.env.VERCEL_ENV;
loadEnvFile(resolve(V6, ".local/instagram-test.env"));
delete process.env.VERCEL_ENV;
const pooled = resolve(V6, ".local/neon-pooled.txt");
let host = "";
try {
  host = new URL(process.env.DATABASE_URL || "").hostname;
} catch {
  host = "";
}
if ((!process.env.DATABASE_URL || !host.includes(TEST_HOST_MARK)) && existsSync(pooled)) {
  process.env.DATABASE_URL = readFileSync(pooled, "utf8").trim();
}
host = new URL(process.env.DATABASE_URL || "").hostname.toLowerCase();
if (!host.endsWith(".neon.tech") || !host.includes(TEST_HOST_MARK)) throw new Error("refusing_non_isolated_database");

process.env.INSTAGRAM_STORE = "sql";
process.env.INSTAGRAM_TEST_HOST = "";
process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED = "off";
process.env.META_USE_CASE_APPROVED = "no";
process.env.INSTAGRAM_AUTO_SYNC = "";

async function main() {
  const { instagramPublicFeedEnabled } = await import("../lib/discover/contentSource");
  const { autoSyncEnabled } = await import("../lib/instagram/autoSync");
  const { loadConsentedInstagramPosts } = await import("../lib/instagram/publicFeed");
  const { searchPublicInstagramPosts } = await import("../lib/instagram/publicSearch");

  const blocked = await loadConsentedInstagramPosts();
  process.env.DISCOVER_INSTAGRAM_PUBLIC_FEED = "on";
  process.env.META_USE_CASE_APPROVED = "yes";
  const open = await loadConsentedInstagramPosts();
  const tagged = searchPublicInstagramPosts("#ART", open).items.map((item) => item.id);
  const otherArtist = await loadConsentedInstagramPosts("artist-does-not-exist");

  console.log(JSON.stringify({
    feedFlagOff: instagramPublicFeedEnabled({ DISCOVER_INSTAGRAM_PUBLIC_FEED: "off", META_USE_CASE_APPROVED: "yes" }),
    autoSyncFlagOff: autoSyncEnabled({}),
    blockedWhenFlagsOff: blocked.length,
    visibleWhenFlagsOn: open.length,
    artSearch: tagged,
    otherArtist: otherArtist.length,
  }));
  process.exit(0);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "failed";
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
  process.exit(1);
});
