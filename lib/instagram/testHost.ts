type Env = Record<string, string | undefined>;

/** Public signup stays closed on the test host. The one test artist is created in the isolated database. */
export function testHostSignupAllowed(env: Env = process.env): boolean {
  return env.INSTAGRAM_TEST_HOST !== "1";
}

/** Login on the test host accepts only the listed emails. Production is unchanged when the flag is off. */
export function testHostLoginAllowed(email: string, env: Env = process.env): boolean {
  if (env.INSTAGRAM_TEST_HOST !== "1") return true;
  const allowed = String(env.INSTAGRAM_TEST_LOGIN_EMAILS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return false;
  return allowed.includes(email.trim().toLowerCase());
}

/** Isolated Instagram pilot. Unset on production, so production auth is unchanged. */
export function instagramTestHostEnabled(env: Env = process.env): boolean {
  return env.INSTAGRAM_TEST_HOST === "1";
}

/**
 * When the test host flag is on, only listed ROB artist ids or Instagram handles may use
 * artist routes. An empty list fails closed. Production (flag off) allows every artist.
 */
export function testHostArtistAllowed(
  profile: { artistId: string; instagram?: string | null },
  env: Env = process.env,
): boolean {
  if (!instagramTestHostEnabled(env)) return true;
  const allowed = String(env.INSTAGRAM_TEST_ARTIST_IDS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  if (allowed.length === 0) return false;
  const ids = [profile.artistId, profile.instagram || ""]
    .map((item) => item.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  return ids.some((id) => allowed.includes(id));
}
