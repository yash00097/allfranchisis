import "server-only";

import {
  entrySelect,
  readPlan,
  readProgress,
} from "@/features/library/watch/db";
import {
  buildEntries,
  buildWatchView,
  keySet,
  type TitledSource,
  type WatchEntry,
  type WatchStatus,
  type WatchView,
} from "@/features/library/watch/rules";
import { getPrismaClient } from "@/lib/prisma";
import { resolveImage } from "@/lib/tmdb/images";

export type WatchCardData = Pick<
  WatchView,
  "state" | "done" | "total" | "nextUp"
> & { slug: string; name: string; coverSrc: string | null };

export async function getCollectionWatch({
  userId,
  collection: { id: collectionId, slug, entries },
}: {
  userId: string;
  collection: {
    id: string;
    slug: string;
    entries: WatchEntry<TitledSource>[];
  };
}): Promise<WatchView> {
  const prisma = getPrismaClient();
  const key = { userId, collectionId };
  const [row, plan, progress] = await Promise.all([
    prisma.userCollectionStatus.findUnique({
      where: { userId_collectionId: key },
      select: { status: true, scope: true },
    }),
    readPlan(prisma, key),
    readProgress(
      prisma,
      userId,
      entries.map((e) => e.mediaItemId),
    ),
  ]);
  return buildWatchView({
    slug,
    entries,
    status: row?.status ?? null,
    scope: row?.scope ?? "ALL",
    plan,
    progress,
  });
}

export async function listWatchLibrary(
  userId: string,
  status: WatchStatus,
): Promise<WatchCardData[]> {
  const prisma = getPrismaClient();
  const statuses = await prisma.userCollectionStatus.findMany({
    where: { userId, status },
    orderBy: { updatedAt: "desc" },
    select: {
      scope: true,
      collection: {
        select: {
          id: true,
          slug: true,
          name: true,
          coverImageUrl: true,
          media: { orderBy: { displayOrder: "asc" }, select: entrySelect },
        },
      },
    },
  });
  if (!statuses.length) return [];

  const [planRows, progress] = await Promise.all([
    prisma.userCollectionPlanItem.findMany({
      where: {
        userId,
        collectionId: { in: statuses.map((s) => s.collection.id) },
      },
      select: { collectionId: true, mediaItemId: true, seasonNumber: true },
    }),
    readProgress(
      prisma,
      userId,
      statuses.flatMap((s) => s.collection.media.map((m) => m.mediaItemId)),
    ),
  ]);

  return statuses.map(({ scope, collection }) => {
    const { id, slug, name, coverImageUrl, media } = collection;
    const { state, done, total, nextUp } = buildWatchView({
      slug,
      entries: buildEntries(media),
      status,
      scope,
      plan: keySet(planRows.filter((r) => r.collectionId === id)),
      progress,
    });
    return {
      slug,
      name,
      coverSrc: resolveImage(coverImageUrl, "w780"),
      state,
      done,
      total,
      nextUp,
    };
  });
}

async function getCollectionStatuses({
  userId,
  collectionIds,
}: {
  userId: string;
  collectionIds: string[];
}): Promise<Map<string, WatchStatus>> {
  if (collectionIds.length === 0) return new Map();

  const rows = await getPrismaClient().userCollectionStatus.findMany({
    where: { userId, collectionId: { in: collectionIds } },
    select: { collectionId: true, status: true },
  });

  return new Map(rows.map((row) => [row.collectionId, row.status]));
}

// Adds the viewer's status badge to each collection; null when signed out.
export async function withWatchStatuses<T extends { id: string }>(
  userId: string | undefined,
  collections: T[],
): Promise<(T & { status: WatchStatus | null })[]> {
  const statuses = userId
    ? await getCollectionStatuses({
        userId,
        collectionIds: collections.map(({ id }) => id),
      })
    : null;
  return collections.map((collection) => ({
    ...collection,
    status: statuses?.get(collection.id) ?? null,
  }));
}
