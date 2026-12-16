# ROB production stability — operator actions required

Code fixes in `fix/rob-production-stability` reduce connection pressure but **do not fully resolve** `EMAXCONNSESSION` while Production `DATABASE_URL` remains on the Supabase **session** pooler (port **5432**, pool_size **15**).

## Function region (bom1)

Do **not** pin Functions to `icn1` in this PR. Production portfolio latency was optimized by running near Supabase (`ap-south-1` / **bom1**). `vercel.json` must not override the project region back to Seoul.

## Required before declaring production fixed

1. Complete isolated Preview validation on a **general-dev** Neon DB (`rob-dev-preview` / path containing `v8_preview`). Do **not** reuse Neon Secrets that may be Meta review DBs.
2. In Supabase Dashboard → Connect, copy the **Transaction pooler** URI (port **6543**) — apply only after separate compatibility approval.
3. In Vercel → Project `art-fair-platform` → Settings → Environment Variables → Production:
   - Set `DATABASE_URL` to the transaction pooler URI **only after approval**.
   - Append `?pgbouncer=true` (official Prisma + Supabase serverless guidance).
   - Keep `DIRECT_URL` as session (5432) or direct DB URI for Prisma CLI / migrations only.
4. Redeploy Production after any env change (Vercel bakes env into the deployment).
5. Confirm with authorized `GET /api/health/db` (admin session or `CRON_SECRET`) that `pool.mode` is `transaction` and `sessionPoolerRisk` is `false`.
6. Optionally set `DATABASE_POOL_MAX=1` explicitly (code already defaults to 1 in production).

### Prisma 7.3 + `@prisma/adapter-pg` + `pg` Pool notes

- Official docs support this stack with Transaction pooler + `PrismaPg` + `pgbouncer=true`.
- Still require Preview verification of prepared statements, transactions, advisory locks, and community idempotency before Production cutover.
- Runtime DDL on the connect path was removed; remaining risk is any other long-lived session features / DDL elsewhere.

Do **not** raise Supabase pool_size alone as the only fix. Do **not** point Preview at Production DB for load tests.

## Community schema (DDL hook removal)

Read-only probe against the shared Supabase project confirmed these objects already exist:

- Tables: `CommunityPost`, `CommunityBoard`, `CommunityTopic`
- Columns: `CommunityPost.imageUrls`, `boardNumber`, `viewCount`, `boardId`, `CommunityTopic.room`
- Unique index: `CommunityPost_boardId_boardNumber_key`

Re-run: `node scripts/check-community-schema-readonly.mjs`

## Monitoring

- Monitor Vercel runtime logs for `category":"connection_saturation"` and `event":"db_failure"`.

## Safe deploy order

1. Provision general-dev Neon Preview DB (`rob-dev-preview`, Free tier OK).
2. Point Preview-only / branch-scoped `DATABASE_URL` at that Neon DB (gate: `*.neon.tech` + `/v8_preview`).
3. Green CI + green Preview + login/community smoke.
4. Merge/deploy code **without** changing Production pooler first (DDL-removal + auth 503 still help under session mode).
5. Separately approve + apply Transaction pooler cutover after compatibility checks.
6. Device-test browser + installed/standalone login.
