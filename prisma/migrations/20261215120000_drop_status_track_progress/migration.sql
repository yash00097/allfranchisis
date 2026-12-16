-- Cutoff: once the new code ships, new rows default to trackProgress = false, so an
-- unbounded INSERT would tick titles for collections completed after the deploy.
INSERT INTO "UserMediaProgress" ("userId", "mediaItemId", "seasonNumber", "watchedAt")
SELECT s."userId", cm."mediaItemId", -1, now()
FROM "UserCollectionStatus" s
JOIN "CollectionMedia" cm ON cm."collectionId" = s."collectionId"
WHERE s."status" = 'WATCHED' AND s."trackProgress" = false AND s."scope" = 'ALL'
  AND s."updatedAt" < TIMESTAMP '2026-12-16 00:00:00'
ON CONFLICT DO NOTHING;

ALTER TABLE "UserCollectionStatus" DROP COLUMN "trackProgress";
