-- Notification preference used by community post alerts.
-- Additive only. Do not run against the production database without a separate approval.
-- Safe to run more than once. Existing profile rows keep their current values.
-- New rows default to false, so nobody is newly subscribed by this change.

ALTER TABLE "ArtistProfile" ADD COLUMN IF NOT EXISTS "notify_new_community_post" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "GalleryProfile" ADD COLUMN IF NOT EXISTS "notify_new_community_post" BOOLEAN NOT NULL DEFAULT FALSE;
