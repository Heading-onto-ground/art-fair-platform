# ROB Preview DB recovery (reuse existing Neon)

## What we can prove without decrypting Secrets

Vercel marks branch Preview `DATABASE_URL` as **Secret** (write-only).  
`vercel env pull` / agent token access cannot read the value back. Host/DB-name/liveness therefore cannot be re-probed from this agent.

| Branch | Preview `DATABASE_URL` present | Historical Preview build | Inference |
|---|---|---|---|
| `feat/rob-v8-artist-community` | Yes (Secret, ~11d) | Ready (~1m builds) | Passed `assert-preview-db` → was `*.neon.tech` + `/v8_preview` then |
| `release/rob-design-a` | Yes (Secret, ~9d) | Ready (~1m builds) | Same inference |
| `fix/rob-production-stability` | No branch override | Error (~5–7s) | Inherits shared Supabase URL → gate blocks |

Historical Ready Preview URLs still respond with **401** (preview access password). That proves the deployment artifact is up, not that Neon accepts new connections today.

## Recommended reuse (user approval required)

1. Open Vercel → `art-fair-platform` → Settings → Environment Variables.
2. Open Preview `DATABASE_URL` for `feat/rob-v8-artist-community` (preferred) or `release/rob-design-a`.
3. Copy the value in the dashboard (do not paste into chat if avoidable).
4. Add the **same** value as:
   - Environment: **Preview**
   - Git Branch: **`fix/rob-production-stability`**
   - Key: `DATABASE_URL`
5. Optionally copy `DATABASE_POOL_MAX=1` for the same branch.
6. Do **not** edit Production `DATABASE_URL`.
7. Redeploy PR #102 Preview (push empty commit or Vercel Redeploy).
8. Confirm build > ~30s and not “Preview refused…”.
9. Unlock preview password → smoke login / community / `/api/health/db` (authorized).

## If dashboard copy fails (DB dead / wrong schema)

Only then create a new Neon Free DB named/path `v8_preview` ($0 within free quotas) and set it as Preview branch `DATABASE_URL` for this PR.

## Emergency Production path (only if Preview stays blocked)

If artist-facing outage requires shipping without Preview:

1. Keep Production DATABASE_URL unchanged for the first code deploy (DDL-removal + auth 503 still help under session pooler).
2. Require green GitHub CI (already observed success on `35b5f05`).
3. Deploy Production from the PR after explicit approval.
4. Keep rollback target: prior Ready production deployment id.
5. Defer transaction-pooler env cutover until after a short soak.

This path skips isolated Preview smoke — higher risk; use only with explicit approval.
