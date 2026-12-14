# ROB production stability — operator actions required

Code fixes in `fix/rob-production-stability` reduce connection pressure but **do not fully resolve** `EMAXCONNSESSION` while Production `DATABASE_URL` remains on the Supabase **session** pooler (port **5432**, pool_size **15**).

## Required before declaring production fixed

1. In Supabase Dashboard → Connect, copy the **Transaction pooler** URI (port **6543**).
2. In Vercel → Project `art-fair-platform` → Settings → Environment Variables → Production:
   - Set `DATABASE_URL` to the transaction pooler URI.
   - Append `?pgbouncer=true` (official Prisma + Supabase serverless guidance for prepared statements).
   - Keep `DIRECT_URL` as session (5432) or direct DB URI for Prisma CLI / migrations only.
3. Redeploy Production after the env change (Vercel bakes env into the deployment).
4. Confirm with authorized `GET /api/health/db` (admin session or `CRON_SECRET`) that `pool.mode` is `transaction` and `sessionPoolerRisk` is `false`.
5. Optionally set `DATABASE_POOL_MAX=1` explicitly (code already defaults to 1 in production).

### Prisma 7.3 + `@prisma/adapter-pg` + `pg` Pool notes

- Official docs support this stack with Transaction pooler + `PrismaPg` + `pgbouncer=true`.
- `pgbouncer=true` is **recommended** by Prisma/Supabase for serverless; it is not optional window dressing when using transaction mode.
- Compatibility is **doc-aligned**, not production smoke-tested on this repo’s Production env (do not change Production URL until build is green and Preview/isolated smoke exists).
- Runtime DDL on the connect path was removed; remaining risk is any other long-lived session features / DDL elsewhere.

Do **not** raise Supabase pool_size alone as the only fix. Do **not** point Preview at Production DB for load tests.

## Community schema (DDL hook removal)

Read-only probe against the shared Supabase project confirmed these objects already exist:

- Tables: `CommunityPost`, `CommunityBoard`, `CommunityTopic`
- Columns: `CommunityPost.imageUrls`, `boardNumber`, `viewCount`, `boardId`, `CommunityTopic.room`
- Unique index: `CommunityPost_boardId_boardNumber_key`

Re-run: `node scripts/check-community-schema-readonly.mjs`

## Optional

- Keep Vercel function region pinned to `icn1` (set in `vercel.json`). Cron routes use the same function region; they continue to run, with higher DB RTT vs `bom1` (DB region ap-south-1).
- Monitor Vercel runtime logs for `category":"connection_saturation"` and `event":"db_failure"`.

## Safe deploy order

1. Merge only after CI typecheck/build/tests are green on the PR.
2. Deploy code (session pooler still OK for the DDL-removal + auth fixes).
3. Verify login / community / health (authorized).
4. Then change Production `DATABASE_URL` to 6543 + `pgbouncer=true` and redeploy.
5. Re-check `/api/health/db` and watch logs 15/30/60 minutes.
6. Device-test browser + installed/standalone login.
