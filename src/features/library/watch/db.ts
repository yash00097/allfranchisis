import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import {
  buildEntries,
  keySet,
  newRows,
  type ProgressRow,
  summarize,
} from "@/features/library/watch/rules";

export type Tx = Prisma.TransactionClient;
export type Completed = { slug: string; name: string }[];

export const entrySelect = {
  mediaItemId: true,
  displayOrder: true,
  isRecommended: true,
  mediaItem: { select: { title: true, tmdbId: true, mediaType: true } },
  seasonGroups: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      displayOrder: true,
      seasons: { select: { seasonNumber: true } },
    },
  },
} satisfies Prisma.CollectionMediaSelect;

export const loadCollection = (tx: Tx, slug: string) =>
  tx.collection.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      media: { orderBy: { displayOrder: "asc" }, select: entrySelect },
    },
  });

export async function readProgress(
  tx: Tx,
  userId: string,
  mediaItemIds: string[],
) {
  const rows = await tx.userMediaProgress.findMany({
    where: { userId, mediaItemId: { in: [...new Set(mediaItemIds)] } },
    select: { mediaItemId: true, seasonNumber: true },
  });
  return keySet(rows);
}

export async function readPlan(
  tx: Tx,
  key: { userId: string; collectionId: string },
) {
  const rows = await tx.userCollectionPlanItem.findMany({
    where: key,
    select: { mediaItemId: true, seasonNumber: true },
  });
  return keySet(rows);
}

// D7: a tick completes every In Progress collection of the user that it finishes.
async function completeFinished(
  tx: Tx,
  userId: string,
  mediaItemIds: string[],
  alsoCheck?: string,
): Promise<Completed> {
  const rows = await tx.userCollectionStatus.findMany({
    where: {
      userId,
      status: "WATCHING",
      OR: [
        {
          collection: {
            media: { some: { mediaItemId: { in: mediaItemIds } } },
          },
        },
        ...(alsoCheck ? [{ collectionId: alsoCheck }] : []),
      ],
    },
    select: {
      collectionId: true,
      scope: true,
      collection: {
        select: {
          slug: true,
          name: true,
          media: { orderBy: { displayOrder: "asc" }, select: entrySelect },
        },
      },
    },
  });
  if (!rows.length) return [];

  const plan = await tx.userCollectionPlanItem.findMany({
    where: { userId, collectionId: { in: rows.map((r) => r.collectionId) } },
    select: { collectionId: true, mediaItemId: true, seasonNumber: true },
  });
  const progress = await readProgress(
    tx,
    userId,
    rows.flatMap((r) => r.collection.media.map((m) => m.mediaItemId)),
  );

  const finished = rows.filter(
    ({ collectionId, scope, collection }) =>
      summarize({
        entries: buildEntries(collection.media),
        scope,
        plan: keySet(plan.filter((p) => p.collectionId === collectionId)),
        progress,
      }).complete,
  );
  if (!finished.length) return [];

  await tx.userCollectionStatus.updateMany({
    where: {
      userId,
      status: "WATCHING",
      collectionId: { in: finished.map((r) => r.collectionId) },
    },
    data: { status: "WATCHED" },
  });
  return finished.map(({ collection: { slug, name } }) => ({ slug, name }));
}

export async function tick(
  tx: Tx,
  userId: string,
  rows: ProgressRow[],
  { alsoCheck }: { alsoCheck?: string } = {},
): Promise<{ inserted: ProgressRow[]; completed: Completed }> {
  const progress = await readProgress(
    tx,
    userId,
    rows.map((r) => r.mediaItemId),
  );
  const inserted = newRows(rows, progress);
  if (inserted.length)
    await tx.userMediaProgress.createMany({
      data: inserted.map((row) => ({ userId, ...row })),
      skipDuplicates: true,
    });
  const completed =
    inserted.length || alsoCheck
      ? await completeFinished(
          tx,
          userId,
          inserted.map((r) => r.mediaItemId),
          alsoCheck,
        )
      : [];
  return { inserted, completed };
}
