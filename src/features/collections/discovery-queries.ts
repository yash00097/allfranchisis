import "server-only";

import { unstable_cache } from "next/cache";
import {
  COLLECTIONS_TAG,
  DISCOVERY_TAG,
  reviveDates,
} from "@/features/collections/cache";
import { getPrismaClient } from "@/lib/prisma";

// More than a shelf shows, so /collections still fills shelves after removing repeats.
const SHELF_CANDIDATES = 12;
const mediaCount = { _count: { select: { media: true } } } as const;

export async function listCollectionDiscovery() {
  return reviveDates(
    await unstable_cache(readCollectionDiscovery, ["collection-discovery-v2"], {
      tags: [COLLECTIONS_TAG, DISCOVERY_TAG],
      revalidate: 300,
    })(),
  );
}

async function readCollectionDiscovery() {
  const prisma = getPrismaClient();
  const [recentlyUpdated, favoriteGroups, watchedGroups] = await Promise.all([
    prisma.collection.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: SHELF_CANDIDATES,
      include: mediaCount,
    }),
    prisma.userCollectionFavorite.groupBy({
      by: ["collectionId"],
      orderBy: [{ _count: { collectionId: "desc" } }, { collectionId: "asc" }],
      take: SHELF_CANDIDATES,
      _count: { collectionId: true },
    }),
    prisma.userCollectionStatus.groupBy({
      by: ["collectionId"],
      where: { status: "WATCHED" },
      orderBy: [{ _count: { collectionId: "desc" } }, { collectionId: "asc" }],
      take: SHELF_CANDIDATES,
      _count: { collectionId: true },
    }),
  ]);

  const [mostFavorited, mostWatched] = await Promise.all([
    readRanked(favoriteGroups),
    readRanked(watchedGroups),
  ]);
  return { recentlyUpdated, mostFavorited, mostWatched };
}

// `id IN (...)` returns rows in any order; this restores the ranking.
async function readRanked(ranking: { collectionId: string }[]) {
  const collections = await getPrismaClient().collection.findMany({
    where: { id: { in: ranking.map(({ collectionId }) => collectionId) } },
    include: mediaCount,
  });
  const byId = new Map(
    collections.map((collection) => [collection.id, collection]),
  );
  return ranking.flatMap(({ collectionId }) => byId.get(collectionId) ?? []);
}
