# ROB Preview database isolation setup

## Why Preview builds fail

`npm run build` runs `scripts/assert-preview-db.mjs` first.

When `VERCEL_ENV=preview`, the build exits unless `DATABASE_URL` matches **all** of:

1. Host ends with `.neon.tech`
2. Path contains `/v8_preview`
3. Host does **not** include production Supabase ref prefix `vvdx`

This is intentional. It blocks Preview from using Production Supabase.

## Current Vercel state (observed)

| Scope | Finding |
|---|---|
| Shared `DATABASE_URL` (Production + Preview + Development) | Present; Preview for unscoped branches inherits this and fails the gate |
| Branch `Preview (feat/rob-v8-artist-community)` | Has its own `DATABASE_URL` (likely historical Neon) |
| Branch `Preview (release/rob-design-a)` | Has its own `DATABASE_URL` |
| Branch `fix/rob-production-stability` | **No** branch-scoped Preview DB override → inherits shared URL → **blocked** |

Secrets were not printed. Neon CLI is not authenticated in this agent environment, so existing Neon project liveness is **UNKNOWN**.

## Safe fix (operator)

1. Create or reuse a Neon project (Free plan is enough for Preview smoke: **$0**/month within free quotas).
2. Create database / branch whose connection path includes `v8_preview`  
   Example accepted shape: `postgresql://USER:PASS@ep-xxx.REGION.aws.neon.tech/v8_preview`
3. In Vercel → Project `art-fair-platform` → Settings → Environment Variables:
   - Add **Preview** (and optionally git-branch `fix/rob-production-stability`) `DATABASE_URL` = Neon URL above
   - **Do not** overwrite Production `DATABASE_URL`
   - Prefer removing Preview from the shared Production+Preview+Development variable, or override Preview with Neon so Preview never falls back to Supabase
4. Optionally set Preview `DATABASE_POOL_MAX=1`
5. Redeploy the Preview for PR #102
6. Confirm build succeeds, then run login / community smoke on the Preview URL

## Cost estimate

- Neon Free: **$0**/month within plan limits (projects/branches/CU-hours/storage caps apply)
- Launch/Scale: only if free quotas are exceeded (usage-based)

## What this agent will not do

- Weaken or delete `assert-preview-db.mjs` / `assertPreviewDatabase()`
- Change Production `DATABASE_URL`
- Create a Neon project without operator Neon credentials / approval
- Merge the PR or deploy Production
