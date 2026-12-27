type Env = Record<string, string | undefined>;

/**
 * General artist connections stay closed on deployed environments until Meta approval
 * and an explicit launch switch. Before launch only listed test artists may connect.
 */
export function instagramConnectionAllowed(
  profile: { id: string; artistId: string },
  env: Env = process.env,
): boolean {
  const deployed =
    env.VERCEL_ENV === "production" ||
    env.VERCEL_ENV === "preview" ||
    env.NODE_ENV === "production";
  if (!deployed) return env.INSTAGRAM_CONNECTION_ENABLED !== "off";

  if (env.INSTAGRAM_CONNECTION_ENABLED === "on" && env.META_USE_CASE_APPROVED === "yes") {
    return true;
  }
  // The separate review host already restricts every artist route to its own allowlist.
  if (env.INSTAGRAM_TEST_HOST === "1") return true;

  const allowed = String(env.INSTAGRAM_PRELAUNCH_ARTIST_IDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(profile.id) || allowed.includes(profile.artistId);
}

export function instagramAutomationAllowed(env: Env = process.env): boolean {
  const deployed =
    env.VERCEL_ENV === "production" ||
    env.VERCEL_ENV === "preview" ||
    env.NODE_ENV === "production";
  if (!deployed) return true;
  return (
    (env.INSTAGRAM_CONNECTION_ENABLED === "on" && env.META_USE_CASE_APPROVED === "yes") ||
    env.INSTAGRAM_TEST_HOST === "1"
  );
}
