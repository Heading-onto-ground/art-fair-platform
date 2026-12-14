/**
 * Preview build gate: refuse any DATABASE_URL that is not the isolated Neon preview DB.
 * Required shape (all must hold when VERCEL_ENV=preview):
 * - host ends with `.neon.tech`
 * - pathname includes `/v8_preview`
 * - host must not include production Supabase project ref prefix `vvdx`
 *
 * Do not weaken this gate to make Preview green against Production.
 */
function previewDatabaseBlocked(vercelEnv, databaseUrl) {
  if (vercelEnv !== "preview") return false;
  try {
    const url = new URL(databaseUrl || "");
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    return host.includes("vvdx") || !host.endsWith(".neon.tech") || !path.includes("/v8_preview");
  } catch {
    return true;
  }
}

if (previewDatabaseBlocked(process.env.VERCEL_ENV, process.env.DATABASE_URL)) {
  console.error("Preview refused: database is not the isolated preview database.");
  console.error(
    "Required: Vercel Preview DATABASE_URL host=*.neon.tech path containing /v8_preview (not Supabase/vvdx)."
  );
  console.error(
    "Set a Preview-only (or branch-scoped) DATABASE_URL. Do not change Production DATABASE_URL."
  );
  console.error("See docs/ROB_PREVIEW_DB_SETUP.md");
  process.exit(1);
}
