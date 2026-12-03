export function previewDatabaseBlocked(vercelEnv: string | undefined, databaseUrl: string | undefined) {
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

export function assertPreviewDatabase() {
  if (previewDatabaseBlocked(process.env.VERCEL_ENV, process.env.DATABASE_URL)) {
    throw new Error("Preview refused: database is not the isolated preview database.");
  }
}
