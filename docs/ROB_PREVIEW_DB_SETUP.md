# ROB Preview database isolation setup

## Why Preview builds fail

`npm run build` runs `scripts/assert-preview-db.mjs` first.

When `VERCEL_ENV=preview`, the build exits unless `DATABASE_URL` matches **all** of:

1. Host ends with `.neon.tech`
2. Path contains `/v8_preview`
3. Host does **not** include production Supabase ref prefix `vvdx`

This is intentional. It blocks Preview from using Production Supabase.

## Do not reuse unknown Neon Secrets

Existing branch Preview `DATABASE_URL` Secrets (`feat/rob-v8-artist-community`, `release/rob-design-a`) must **not** be copied until confirmed **not** Meta review DBs. Prefer a dedicated general-dev Neon project such as **`rob-dev-preview`**.

## Current Vercel state (observed)

| Scope | Finding |
|---|---|
| Shared `DATABASE_URL` (Production + Preview + Development) | Present; unscoped Preview inherits this and fails the gate |
| Branch Preview Secrets on older branches | Present; purpose (Meta vs general-dev) **unconfirmed** — do not copy |
| Branch `fix/rob-production-stability` | No safe general-dev override yet → **blocked** |

## Safe fix (operator) — general-dev Neon

1. In Neon console, create/use Free project **`rob-dev-preview`** (or equivalent).
2. Create a database whose path includes `v8_preview`.
3. In Vercel → `art-fair-platform` → Environment Variables:
   - Add **Preview** (optionally git-branch scoped) `DATABASE_URL` = that Neon URI
   - **Do not** overwrite Production `DATABASE_URL`
   - Do not attach Meta review DBs
4. Optionally set Preview `DATABASE_POOL_MAX=1`
5. Redeploy the PR Preview and run login/community smoke

## Cost estimate

- Neon Free: **$0**/month within plan limits (no new paid infra required)

## What agents must not do

- Weaken or delete the Preview gate
- Change Production `DATABASE_URL`
- Copy unconfirmed Neon Secrets
- Create paid Neon/Vercel add-ons without approval
