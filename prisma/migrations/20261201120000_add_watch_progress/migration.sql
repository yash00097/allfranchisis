CREATE TYPE "WatchScope" AS ENUM ('ALL', 'RECOMMENDED', 'CUSTOM');

ALTER TABLE "UserCollectionStatus" ADD COLUMN "scope" "WatchScope" NOT NULL DEFAULT 'ALL';

CREATE TABLE "UserMediaProgress" (
    "userId" TEXT NOT NULL,
    "mediaItemId" TEXT NOT NULL,
    "seasonNumber" INTEGER NOT NULL,
    "watchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserMediaProgress_pkey" PRIMARY KEY ("userId","mediaItemId","seasonNumber")
);

CREATE TABLE "UserCollectionPlanItem" (
    "userId" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "mediaItemId" TEXT NOT NULL,
    "seasonNumber" INTEGER NOT NULL,

    CONSTRAINT "UserCollectionPlanItem_pkey" PRIMARY KEY ("userId","collectionId","mediaItemId","seasonNumber")
);

CREATE INDEX "UserMediaProgress_mediaItemId_idx" ON "UserMediaProgress"("mediaItemId");

CREATE INDEX "UserCollectionPlanItem_collectionId_mediaItemId_idx" ON "UserCollectionPlanItem"("collectionId", "mediaItemId");

ALTER TABLE "UserMediaProgress" ADD CONSTRAINT "UserMediaProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserMediaProgress" ADD CONSTRAINT "UserMediaProgress_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserCollectionPlanItem" ADD CONSTRAINT "UserCollectionPlanItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserCollectionPlanItem" ADD CONSTRAINT "UserCollectionPlanItem_collectionId_mediaItemId_fkey" FOREIGN KEY ("collectionId", "mediaItemId") REFERENCES "CollectionMedia"("collectionId", "mediaItemId") ON DELETE CASCADE ON UPDATE CASCADE;

