# ROB Preview DB recovery notes

## Policy update

**Do not copy** existing branch Neon Secrets until their purpose is confirmed.

Unconfirmed candidates:

- Preview `DATABASE_URL` on `feat/rob-v8-artist-community`
- Preview `DATABASE_URL` on `release/rob-design-a`

These may be Meta review databases. Treat as **not reusable for general development** until an operator verifies otherwise.

## Preferred path

Create/use general-dev Neon project **`rob-dev-preview`** with database path containing `v8_preview`, then set Preview-only (or PR-branch) `DATABASE_URL` in Vercel. See `docs/ROB_PREVIEW_DB_SETUP.md`.

## Why Secrets cannot be agent-probed

Vercel marks these `DATABASE_URL` values as Secret (write-only). `vercel env pull` returns `[SENSITIVE]`. Agents cannot print host/db liveness from Secrets without a dashboard copy or operator-provided non-secret Config value.

## Historical evidence only

Older Ready Preview builds (~1 minute) on those branches imply the gate once accepted a Neon `/v8_preview` URL. That does **not** authorize reuse for PR #102.
