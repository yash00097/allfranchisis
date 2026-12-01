ALTER TABLE "UserCollectionStatus" ADD COLUMN "trackProgress" BOOLEAN NOT NULL DEFAULT false;

UPDATE "UserCollectionStatus" SET "trackProgress" = true WHERE "status" = 'WATCHING';
