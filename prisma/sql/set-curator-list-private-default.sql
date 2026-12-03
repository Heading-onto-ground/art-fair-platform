-- New curator lists stay private unless the owner publishes them.
-- Additive only. Do not run against the production database without a separate approval.
-- Existing rows keep the visibility they already have. This changes the default for future rows.

ALTER TABLE "CuratorList" ALTER COLUMN "isPublic" SET DEFAULT false;
