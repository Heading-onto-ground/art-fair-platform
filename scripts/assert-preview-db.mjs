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
  process.exit(1);
}
