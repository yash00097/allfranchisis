import "server-only";

import { getPrismaClient } from "@/lib/prisma";
import {
  buildEntries,
  type EntryRef,
  formatSeasonLabel,
  type ProgressRow,
  type ProgressSummary,
  rowKey,
  summarizeProgress,
  type WatchScope,
} from "@/features/library/progress/rules";

const keySet = (rows: ProgressRow[]) => new Set(rows.map(rowKey));

export async function getWatchTracking({
  userId,
  collectionId,
  mediaItemIds,
}: {
  userId: string;
  collectionId: string;
  mediaItemIds: string[];
}): Promise<{
  scope: WatchScope;
  trackProgress: boolean;
  plan: Set<string>;
  progress: Set<string>;
}> {
  const prisma = getPrismaClient();
  const [status, planRows, progressRows] = await Promise.all([
    prisma.userCollectionStatus.findUnique({
      where: { userId_collectionId: { userId, collectionId } },
      select: { scope: true, trackProgress: true },
    }),
    prisma.userCollectionPlanItem.findMany({
      where: { userId, collectionId },
      select: { mediaItemId: true, seasonNumber: true },
    }),
    mediaItemIds.length
      ? prisma.userMediaProgress.findMany({
          where: { userId, mediaItemId: { in: mediaItemIds } },
          select: { mediaItemId: true, seasonNumber: true },
        })
      : [],
  ]);
  return {
    scope: status?.scope ?? "ALL",
    trackProgress: status?.trackProgress ?? false,
    plan: keySet(planRows),
    progress: keySet(progressRows),
  };
}

export type WatchingRow = {
  collection: {
    id: string;
    slug: string;
    name: string;
    coverImageUrl: string | null;
  };
  summary: Omit<ProgressSummary, "inScopeKeys" | "doneKeys">;
  nextUpTitle: string | null;
  nextUpSeasonLabel: string | null;
  nextUpHref: string | null;
  nextUpRef: EntryRef | null;
};

export async function listWatchingProgress(
  userId: string,
): Promise<WatchingRow[]> {
  const prisma = getPrismaClient();
  const statuses = await prisma.userCollectionStatus.findMany({
    where: { userId, status: "WATCHING" },
    orderBy: { updatedAt: "desc" },
    select: {
      scope: true,
      collection: {
        select: {
          id: true,
          slug: true,
          name: true,
          coverImageUrl: true,
          media: {
            orderBy: { displayOrder: "asc" },
            select: {
              mediaItemId: true,
              displayOrder: true,
              isRecommended: true,
              mediaItem: {
                select: { title: true, tmdbId: true, mediaType: true },
              },
              seasonGroups: {
                orderBy: { displayOrder: "asc" },
                select: {
                  id: true,
                  displayOrder: true,
                  seasons: { select: { seasonNumber: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!statuses.length) return [];

  const collectionIds = statuses.map(({ collection }) => collection.id);
  const mediaItemIds = [
    ...new Set(
      statuses.flatMap(({ collection }) =>
        collection.media.map((m) => m.mediaItemId),
      ),
    ),
  ];
  const [planRows, progressRows] = await Promise.all([
    prisma.userCollectionPlanItem.findMany({
      where: { userId, collectionId: { in: collectionIds } },
      select: { collectionId: true, mediaItemId: true, seasonNumber: true },
    }),
    prisma.userMediaProgress.findMany({
      where: { userId, mediaItemId: { in: mediaItemIds } },
      select: { mediaItemId: true, seasonNumber: true },
    }),
  ]);
  const progress = keySet(progressRows);

  return statuses.map(({ scope, collection }) => {
    const { media, ...info } = collection;
    const { inScopeKeys, doneKeys, ...summary } = summarizeProgress({
      entries: buildEntries(media),
      scope,
      plan: keySet(planRows.filter((r) => r.collectionId === info.id)),
      progress,
    });
    const next = summary.nextUp;
    const item = next
      ? media.find((m) => m.mediaItemId === next.mediaItemId)?.mediaItem
      : null;
    const seasons = next?.seasonNumbers;
    return {
      collection: info,
      summary,
      nextUpTitle: item?.title ?? null,
      nextUpSeasonLabel: seasons?.length ? formatSeasonLabel(seasons) : null,
      nextUpHref:
        item && next
          ? `/collections/${info.slug}/media/${item.mediaType === "MOVIE" ? "movie" : "tv"}/${item.tmdbId}${seasons?.length ? `?season=${seasons[0]}` : ""}`
          : null,
      nextUpRef: next
        ? { mediaItemId: next.mediaItemId, seasonNumbers: next.seasonNumbers }
        : null,
    };
  });
}
