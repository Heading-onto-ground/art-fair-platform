# ROB production stability — operator actions required

Code fixes in `fix/rob-production-stability` reduce connection pressure but **do not fully resolve** `EMAXCONNSESSION` while Production `DATABASE_URL` remains on the Supabase **session** pooler (port **5432**, pool_size **15**).

## Required before declaring production fixed

1. In Supabase Dashboard → Connect, copy the **Transaction pooler** URI (port **6543**).
2. In Vercel → Project `art-fair-platform` → Settings → Environment Variables → Production:
   - Set `DATABASE_URL` to the transaction pooler URI.
   - Append `?pgbouncer=true` if not already present.
   - Keep `DIRECT_URL` (or a session/direct URI) for Prisma CLI / migrations only.
3. Redeploy Production after the env change (Vercel bakes env into the deployment).
4. Confirm with `GET /api/health/db` that `pool.mode` is `transaction` and `sessionPoolerRisk` is `false`.
5. Optionally set `DATABASE_POOL_MAX=1` explicitly (code already defaults to 1 in production).

Do **not** raise Supabase pool_size alone as the only fix. Do **not** point Preview at Production DB for load tests.

## Optional

- Keep Vercel function region pinned to `icn1` (already set in `vercel.json`).
- Monitor Vercel runtime logs for `category":"connection_saturation"` and `event":"db_failure"`.
