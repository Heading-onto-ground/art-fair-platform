# ROB Instagram production integration

Prepared 4 December 2026. Not applied. Production remains `origin/main` at `c9cc828`. Do not merge `feat/rob-v6-discover-instagram` as a whole.

## What production does today

`app/search/page.tsx` calls `searchRecentPosts()` in `lib/instagram/recentSearch.ts`. That function searches a fixed `APPROVED_PUBLIC` list of four posts. An empty database cannot replace it, and a caption edit on Instagram cannot change it. The production Prisma schema has no Instagram tables.

## What to bring across

Start a branch from `c9cc828` and copy only the Instagram path:

- `lib/instagram/**` except any file that embeds a fixed post list
- `lib/hashtags.ts`
- `app/api/instagram/**`
- `app/api/cron/instagram-sync/route.ts`
- `app/components/InstagramConnectionPanel.tsx`
- `prisma/schema.prisma` Instagram models only
- `prisma/sql/add-instagram-sync.sql`
- `app/privacy`, `app/terms`, `app/data-deletion`, and `lib/legal/**`
- Instagram tests under `__tests__/`

Leave design, layout, color, and type changes on their own branch. Leave open-call, homepage, and community work untouched unless a file is required for the connection panel to compile.

Replace the search page’s `searchRecentPosts(query)` call with posts from `databaseSearchPosts()`. Delete `APPROVED_PUBLIC`. If the query returns no rows, render the existing empty state. Do not put the four catalog posts back.

## Database

Apply `prisma/sql/add-instagram-sync.sql` only after a backup and a separate approval. It adds `InstagramConnection`, `InstagramMedia`, `InstagramDeletionRequest`, and `InstagramApiUsage`. It does not alter existing tables.

Search reads `InstagramMedia` joined to an `ACTIVE` connection. A row is searchable only when `status` is `PUBLISHED`, moderation is `OK`, `consentedAt` is set, and `publishReason` is set. `artistProfileId` keeps one member’s private rows out of another member’s selection. Non-members have no connection and are not collected.

Indexes already in the SQL file:

- `InstagramMedia (status, publishedAt DESC, id DESC)`
- `InstagramMedia (artistProfileId, publishedAt DESC)`
- unique `(connectionId, externalMediaId)`

`publishedAt` is the Graph instant in UTC digits inside `TIMESTAMP WITHOUT TIME ZONE`. Read those digits as UTC. On a Korea-time machine, the default driver treats them as Korea time and shows 10:44 instead of 19:44. `lib/pgTimestamp.ts` keeps the instant. Do not copy the catalog times. The catalog value `2026-12-03T01:44:56.000Z` for `Dge8dMcB-Vt` is that misread. The isolated row now stores `2026-12-03 10:44:56`, which is 19:44 in Korea.

Twenty-five of the twenty-six isolated rows were rewritten by the 4 December media read. `18176286715329055` was not on that page. Its stored `2026-01-16 12:36:37` was left unchanged because there is no Graph string for it in this check.

## Representative work and series

`InstagramMedia.promotedArtworkId` can point at an existing `Artwork`, including one that belongs to a series. The kind `INSTAGRAM_REFERENCE` stores the link only. It does not copy the image file and it does not become a ROB upload. Home, search, and the public profile stay dark until `DISCOVER_INSTAGRAM_PUBLIC_FEED=on` and `META_USE_CASE_APPROVED=yes`. A series editor for Instagram is not added in this candidate.

## Rollback

Do not drop `InstagramConnection`, `InstagramMedia`, `InstagramDeletionRequest`, or `InstagramApiUsage`. Those tables hold the connection, the import history, and the consent and withdrawal times.

1. Take a database dump before any production migration.
2. Set `INSTAGRAM_AUTO_SYNC` off. The cron route then syncs nobody.
3. Set `DISCOVER_INSTAGRAM_PUBLIC_FEED` off, or leave `META_USE_CASE_APPROVED` unset. Home, search, Now, and the public profile then show no Instagram posts.
4. Leave the tables in place. A later switch-on reads the same rows.
5. Do not restore `APPROVED_PUBLIC` or the four saved embeds.

`vercel.json` has no Instagram cron in this candidate. Unsetting the two flags is the whole public rollback.

## Not done here

No production database write. No production deploy. No new Meta app. The 1wh13 connection is unchanged. The one stored time without a Graph string, `18176286715329055`, is still untouched.
