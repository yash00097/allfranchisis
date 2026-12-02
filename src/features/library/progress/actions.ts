"use server";

import * as Sentry from "@sentry/nextjs";
import type { Prisma } from "@/generated/prisma/client";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getPrismaClient } from "@/lib/prisma";
import {
  buildEntries,
  type EntryRef,
  findEntry,
  isInScope,
  isWatchScope,
  newRows,
  type ProgressRow,
  planRows,
  rowKey,
  rowsToUnwatch,
  rowsToWatch,
  summarizeProgress,
  WHOLE_TITLE,
  type WatchEntry,
  type WatchScope,
} from "@/features/library/progress/rules";
import {
  revalidateLibrary,
  revalidateProgress,
} from "@/features/library/revalidate";

type Tx = Prisma.TransactionClient;
type Completed = { slug: string; name: string }[];

const GENERIC_ERROR = "Could not update progress. Please try again.";
const NOT_IN_COLLECTION = "That title is not in this collection.";
const NOT_FOUND = "Collection not found.";
const EMPTY_PLAN = "Choose at least one title.";

const entrySelect = {
  mediaItemId: true,
  displayOrder: true,
  isRecommended: true,
  seasonGroups: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      displayOrder: true,
      seasons: { select: { seasonNumber: true } },
    },
  },
} satisfies Prisma.CollectionMediaSelect;

const keySet = (rows: ProgressRow[]) => new Set(rows.map(rowKey));

const isEntryRef = (value: unknown): value is EntryRef => {
  if (typeof value !== "object" || value === null) return false;
  const { mediaItemId, seasonNumbers } = value as Partial<EntryRef>;
  return (
    typeof mediaItemId === "string" &&
    (seasonNumbers === null ||
      (Array.isArray(seasonNumbers) &&
        seasonNumbers.every((n) => Number.isInteger(n))))
  );
};

const isProgressRow = (value: unknown): value is ProgressRow => {
  if (typeof value !== "object" || value === null) return false;
  const { mediaItemId, seasonNumber } = value as Partial<ProgressRow>;
  return (
    typeof mediaItemId === "string" &&
    Number.isInteger(seasonNumber) &&
    (seasonNumber as number) >= WHOLE_TITLE
  );
};

const loadCollection = (tx: Tx, slug: string) =>
  tx.collection.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      media: { orderBy: { displayOrder: "asc" }, select: entrySelect },
    },
  });

async function readProgress(tx: Tx, userId: string, mediaItemIds: string[]) {
  const rows = await tx.userMediaProgress.findMany({
    where: { userId, mediaItemId: { in: mediaItemIds } },
    select: { mediaItemId: true, seasonNumber: true },
  });
  return keySet(rows);
}

// D7: a tick completes every In Progress collection of the user that it finishes.
async function completeFinished(
  tx: Tx,
  userId: string,
  mediaItemId: string,
): Promise<Completed> {
  const rows = await tx.userCollectionStatus.findMany({
    where: {
      userId,
      status: "WATCHING",
      collection: { media: { some: { mediaItemId } } },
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
  const progress = await readProgress(tx, userId, [
    ...new Set(
      rows.flatMap((r) => r.collection.media.map((m) => m.mediaItemId)),
    ),
  ]);

  const finished = rows.filter(
    ({ collectionId, scope, collection }) =>
      summarizeProgress({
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

type PlanInput = { slug: string; scope: WatchScope; entries: EntryRef[] };

function checkPlanInput({ slug, scope, entries: refs }: PlanInput) {
  if (typeof slug !== "string" || !slug) return "Collection is required.";
  if (typeof scope !== "string" || !isWatchScope(scope))
    return "Invalid watch plan.";
  if (scope === "CUSTOM") {
    if (!Array.isArray(refs) || !refs.length) return EMPTY_PLAN;
    if (!refs.every(isEntryRef)) return NOT_IN_COLLECTION;
  }
  return null;
}

async function resolvePlan(tx: Tx, { slug, scope, entries: refs }: PlanInput) {
  const collection = await loadCollection(tx, slug);
  if (!collection) return { error: NOT_FOUND } as const;
  const entries = buildEntries(collection.media);

  let rows: ProgressRow[] = [];
  if (scope === "CUSTOM") {
    const found = refs.map((ref) => findEntry(entries, ref));
    const matched = found.filter((e): e is WatchEntry => e !== null);
    if (matched.length !== found.length)
      return { error: NOT_IN_COLLECTION } as const;
    rows = planRows([...new Map(matched.map((e) => [e.key, e])).values()]);
  } else if (scope === "RECOMMENDED" && !entries.some((e) => e.isRecommended)) {
    return { error: EMPTY_PLAN } as const;
  }
  return { error: null, collection, entries, rows } as const;
}

async function replacePlanRows(
  tx: Tx,
  key: { userId: string; collectionId: string },
  rows: ProgressRow[],
) {
  await tx.userCollectionPlanItem.deleteMany({ where: key });
  if (rows.length)
    await tx.userCollectionPlanItem.createMany({
      data: rows.map((row) => ({ ...key, ...row })),
      skipDuplicates: true,
    });
}

export async function saveWatchPlan(
  input: PlanInput,
): Promise<{ error: string | null; completed: boolean }> {
  const user = await requireCurrentUser();
  const { slug, scope } = input;
  const fail = (error: string) => ({ error, completed: false });

  const invalid = checkPlanInput(input);
  if (invalid) return fail(invalid);

  try {
    const result = await getPrismaClient().$transaction(
      async (tx): Promise<{ error: string | null; completed: boolean }> => {
        const plan = await resolvePlan(tx, input);
        if (plan.error) return fail(plan.error);
        const { collection, entries, rows } = plan;

        const key = { userId: user.id, collectionId: collection.id };
        await tx.userCollectionStatus.upsert({
          where: { userId_collectionId: key },
          update: { status: "WATCHING", scope, trackProgress: true },
          create: { ...key, status: "WATCHING", scope, trackProgress: true },
        });
        await replacePlanRows(tx, key, rows);

        const { complete } = summarizeProgress({
          entries,
          scope,
          plan: keySet(rows),
          progress: await readProgress(tx, user.id, [
            ...new Set(entries.map((e) => e.mediaItemId)),
          ]),
        });
        // D10: everything in the plan is already ticked through other collections.
        if (complete)
          await tx.userCollectionStatus.update({
            where: { userId_collectionId: key },
            data: { status: "WATCHED" },
          });
        return { error: null, completed: complete };
      },
    );
    if (!result.error) revalidateLibrary([slug]);
    return result;
  } catch (error) {
    Sentry.captureException(error);
    return fail(GENERIC_ERROR);
  }
}

// Changes the plan only: status stays as it is, and no D10 / auto-complete check runs.
export async function editWatchPlan(
  input: PlanInput,
): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const { slug, scope } = input;

  const invalid = checkPlanInput(input);
  if (invalid) return { error: invalid };

  try {
    const error = await getPrismaClient().$transaction(async (tx) => {
      const plan = await resolvePlan(tx, input);
      if (plan.error) return plan.error;

      const key = { userId: user.id, collectionId: plan.collection.id };
      const { count } = await tx.userCollectionStatus.updateMany({
        where: key,
        data: { scope },
      });
      if (!count) return "Start this collection first.";
      await replacePlanRows(tx, key, plan.rows);
      return null;
    });
    if (error) return { error };
    revalidateProgress(slug);
    return { error: null };
  } catch (error) {
    Sentry.captureException(error);
    return { error: GENERIC_ERROR };
  }
}

export async function setEntryWatched(input: {
  slug: string;
  entry: EntryRef;
  watched: boolean;
}): Promise<{
  error: string | null;
  completed: Completed;
  inserted: ProgressRow[];
  reopened: boolean;
}> {
  const user = await requireCurrentUser();
  const { slug, entry: ref, watched } = input;
  const fail = (error: string) => ({
    error,
    completed: [] as Completed,
    inserted: [] as ProgressRow[],
    reopened: false,
  });

  if (typeof slug !== "string" || !slug) return fail("Collection is required.");
  if (!isEntryRef(ref)) return fail(NOT_IN_COLLECTION);
  if (typeof watched !== "boolean") return fail("Invalid watch state.");

  try {
    const result = await getPrismaClient().$transaction(async (tx) => {
      const collection = await loadCollection(tx, slug);
      if (!collection) return fail(NOT_FOUND);
      const entries = buildEntries(collection.media);
      const entry = findEntry(entries, ref);
      if (!entry) return fail(NOT_IN_COLLECTION);

      const { mediaItemId } = entry;
      const progress = await readProgress(tx, user.id, [mediaItemId]);

      if (watched) {
        const inserted = newRows(
          rowsToWatch(entry, entries, progress),
          progress,
        );
        if (inserted.length)
          await tx.userMediaProgress.createMany({
            data: inserted.map((row) => ({ userId: user.id, ...row })),
            skipDuplicates: true,
          });
        const completed = await completeFinished(tx, user.id, mediaItemId);
        return { error: null, completed, inserted, reopened: false };
      }

      // R7: a whole-title row covered the sibling groups; keep them done.
      if (
        entry.seasonNumbers &&
        progress.has(rowKey({ mediaItemId, seasonNumber: WHOLE_TITLE }))
      ) {
        const siblings = entries
          .filter((e) => e.mediaItemId === mediaItemId && e.key !== entry.key)
          .flatMap((e) => e.seasonNumbers ?? []);
        if (siblings.length)
          await tx.userMediaProgress.createMany({
            data: siblings.map((seasonNumber) => ({
              userId: user.id,
              mediaItemId,
              seasonNumber,
            })),
            skipDuplicates: true,
          });
      }
      const { seasonNumbers } = rowsToUnwatch(entry);
      await tx.userMediaProgress.deleteMany({
        where: {
          userId: user.id,
          mediaItemId,
          ...(seasonNumbers === "all"
            ? {}
            : { seasonNumber: { in: seasonNumbers } }),
        },
      });

      const key = { userId: user.id, collectionId: collection.id };
      const status = await tx.userCollectionStatus.findUnique({
        where: { userId_collectionId: key },
        select: { status: true, scope: true },
      });
      let reopened = false;
      if (status?.status === "WATCHED") {
        const plan =
          status.scope === "CUSTOM"
            ? keySet(
                await tx.userCollectionPlanItem.findMany({
                  where: key,
                  select: { mediaItemId: true, seasonNumber: true },
                }),
              )
            : new Set<string>();
        if (isInScope(entry, status.scope, plan)) {
          const { count } = await tx.userCollectionStatus.updateMany({
            where: { ...key, status: "WATCHED" },
            data: { status: "WATCHING" },
          });
          reopened = count > 0;
        }
      }
      return {
        error: null,
        completed: [] as Completed,
        inserted: [],
        reopened,
      };
    });
    if (result.error) return result;
    if (result.completed.length || result.reopened)
      revalidateLibrary([slug, ...result.completed.map((c) => c.slug)]);
    else revalidateProgress(slug);
    return result;
  } catch (error) {
    Sentry.captureException(error);
    return fail(GENERIC_ERROR);
  }
}

export async function undoAutoComplete(input: {
  slug: string;
  inserted: ProgressRow[];
  completedSlugs: string[];
}): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const { slug, inserted, completedSlugs } = input;

  if (typeof slug !== "string" || !slug)
    return { error: "Collection is required." };
  if (
    !Array.isArray(inserted) ||
    !Array.isArray(completedSlugs) ||
    !completedSlugs.every((s) => typeof s === "string")
  )
    return { error: NOT_IN_COLLECTION };
  if (!inserted.every(isProgressRow)) return { error: NOT_IN_COLLECTION };

  try {
    const error = await getPrismaClient().$transaction(async (tx) => {
      const collection = await tx.collection.findUnique({
        where: { slug },
        select: { media: { select: { mediaItemId: true } } },
      });
      if (!collection) return NOT_FOUND;
      const ids = new Set(collection.media.map((m) => m.mediaItemId));
      if (!inserted.every((row) => ids.has(row.mediaItemId)))
        return NOT_IN_COLLECTION;

      // Exact rows only: ticks that existed before the auto-complete survive (D12).
      if (inserted.length)
        await tx.userMediaProgress.deleteMany({
          where: {
            userId: user.id,
            OR: inserted.map(({ mediaItemId, seasonNumber }) => ({
              mediaItemId,
              seasonNumber,
            })),
          },
        });
      if (completedSlugs.length)
        await tx.userCollectionStatus.updateMany({
          where: {
            userId: user.id,
            status: "WATCHED",
            collection: { slug: { in: completedSlugs } },
          },
          data: { status: "WATCHING" },
        });
      return null;
    });
    if (error) return { error };
    revalidateLibrary([slug, ...completedSlugs]);
    return { error: null };
  } catch (error) {
    Sentry.captureException(error);
    return { error: GENERIC_ERROR };
  }
}
