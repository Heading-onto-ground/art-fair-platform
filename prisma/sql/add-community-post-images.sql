-- Community post photos. Safe to run more than once.
-- Copies an existing single image into the list once, and does not delete posts.
ALTER TABLE "CommunityPost" ADD COLUMN IF NOT EXISTS "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "CommunityPost"
SET "imageUrls" = ARRAY["imageUrl"]
WHERE "imageUrl" IS NOT NULL
  AND btrim("imageUrl") <> ''
  AND cardinality("imageUrls") = 0;
