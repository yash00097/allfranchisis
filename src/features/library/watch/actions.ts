"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidateLibrary } from "@/features/library/revalidate";
import {
  type Completed,
  loadCollection,
  readPlan,
  readProgress,
  type Tx,
  tick,
} from "@/features/library/watch/db";
import {
  buildEntries,
  type EntryRef,
  findEntry,
  isEntryRef,
  isInScope,
  isProgressRow,
  isWatchScope,
  isWatchStatus,
  keySet,
  type ProgressRow,
  planRows,
  resolveUndo,
  rowKey,
  rowsForEntries,
  rowsToUnwatch,
  rowsToWatch,
  summarize,
  WHOLE_TITLE,
  type WatchEntry,
  type WatchScope,
  type WatchStatus,
} from "@/features/library/watch/rules";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getPrismaClient } from "@/lib/prisma";

export type PlanInput = {
  slug: string;
  scope: WatchScope;
  entries: EntryRef[];
};
export type TickResult = {
  error: string | null;
  inserted: ProgressRow[];
  completed: Completed;
};
type Result = { error: string | null };
type CollectionKey = { userId: string; collectionId: string };

const GENERIC_ERROR = "Could not update progress. Please try again.";
const SLUG_REQUIRED = "Collection is required.";
const NOT_IN_COLLECTION = "That title is not in this collection.";
const NOT_FOUND = "Collection not found.";
const EMPTY_PLAN = "Choose at least one title.";
const NOT_STARTED = "Start this collection first.";

const failed = (error: string): Result => ({ error });
const noTicks = (error: string): TickResult => ({
  error,
  inserted: [],
  completed: [],
});

// `work` must not write and then return an error: returning does not roll back.
async function transact<T extends Result>(
  work: (tx: Tx) => Promise<T>,
  fail: (error: string) => T,
  slugs: (result: T) => string[],
): Promise<T> {
  try {
    const result = await getPrismaClient().$transaction(work);
    if (!result.error) revalidateLibrary(slugs(result));
    return result;
  } catch (error) {
    Sentry.captureException(error);
    return fail(GENERIC_ERROR);
  }
}

function checkPlanInput({ slug, scope, entries: refs }: PlanInput) {
  if (typeof slug !== "string" || !slug) return SLUG_REQUIRED;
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
    const matched = found.filter((e) => e !== null);
    if (matched.length !== found.length)
      return { error: NOT_IN_COLLECTION } as const;
    rows = planRows([...new Map(matched.map((e) => [e.key, e])).values()]);
  } else if (scope === "RECOMMENDED" && !entries.some((e) => e.isRecommended)) {
    return { error: EMPTY_PLAN } as const;
  }
  return { error: null, collection, entries, rows } as const;
}

async function isPlanComplete(
  tx: Tx,
  userId: string,
  entries: WatchEntry[],
  scope: WatchScope,
  plan: Set<string>,
) {
  const progress = await readProgress(
    tx,
    userId,
    entries.map((e) => e.mediaItemId),
  );
  return summarize({ entries, scope, plan, progress }).complete;
}

async function replacePlanRows(
  tx: Tx,
  key: CollectionKey,
  rows: ProgressRow[],
) {
  await tx.userCollectionPlanItem.deleteMany({ where: key });
  if (rows.length)
    await tx.userCollectionPlanItem.createMany({
      data: rows.map((row) => ({ ...key, ...row })),
      skipDuplicates: true,
    });
}

export async function startWatching(
  input: PlanInput,
): Promise<{ error: string | null; completed: boolean }> {
  const user = await requireCurrentUser();
  const { slug, scope } = input;
  const fail = (error: string) => ({ error, completed: false });

  const invalid = checkPlanInput(input);
  if (invalid) return fail(invalid);

  return transact<{ error: string | null; completed: boolean }>(
    async (tx) => {
      const plan = await resolvePlan(tx, input);
      if (plan.error) return fail(plan.error);
      const { collection, entries, rows } = plan;

      const key = { userId: user.id, collectionId: collection.id };
      await tx.userCollectionStatus.upsert({
        where: { userId_collectionId: key },
        update: { status: "WATCHING", scope },
        create: { ...key, status: "WATCHING", scope },
      });
      await replacePlanRows(tx, key, rows);

      const complete = await isPlanComplete(
        tx,
        user.id,
        entries,
        scope,
        keySet(rows),
      );
      // D10: everything in the plan is already ticked through other collections.
      if (complete)
        await tx.userCollectionStatus.update({
          where: { userId_collectionId: key },
          data: { status: "WATCHED" },
        });
      return { error: null, completed: complete };
    },
    fail,
    () => [slug],
  );
}

// Changes the plan; an In Progress collection whose new plan is already fully ticked moves to Completed.
export async function editPlan(
  input: PlanInput,
): Promise<{ error: string | null; completed: boolean }> {
  const user = await requireCurrentUser();
  const { slug, scope } = input;
  const fail = (error: string) => ({ error, completed: false });

  const invalid = checkPlanInput(input);
  if (invalid) return fail(invalid);

  return transact<{ error: string | null; completed: boolean }>(
    async (tx) => {
      const plan = await resolvePlan(tx, input);
      if (plan.error) return fail(plan.error);
      const { collection, entries, rows } = plan;

      const key = { userId: user.id, collectionId: collection.id };
      const { count } = await tx.userCollectionStatus.updateMany({
        where: key,
        data: { scope },
      });
      if (!count) return fail(NOT_STARTED);
      await replacePlanRows(tx, key, rows);

      const complete = await isPlanComplete(
        tx,
        user.id,
        entries,
        scope,
        keySet(rows),
      );
      if (!complete) return { error: null, completed: false };
      // A Completed collection stays Completed; only In Progress moves.
      const moved = await tx.userCollectionStatus.updateMany({
        where: { ...key, status: "WATCHING" },
        data: { status: "WATCHED" },
      });
      return { error: null, completed: moved.count > 0 };
    },
    fail,
    () => [slug],
  );
}

async function untickEntry(
  tx: Tx,
  userId: string,
  entry: WatchEntry,
  entries: WatchEntry[],
  progress: Set<string>,
) {
  const { mediaItemId } = entry;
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
          userId,
          mediaItemId,
          seasonNumber,
        })),
        skipDuplicates: true,
      });
  }
  const { seasonNumbers } = rowsToUnwatch(entry);
  await tx.userMediaProgress.deleteMany({
    where: {
      userId,
      mediaItemId,
      ...(seasonNumbers === "all"
        ? {}
        : { seasonNumber: { in: seasonNumbers } }),
    },
  });
}

// An unticked in-plan title moves a Completed collection back to In Progress.
async function reopenIfInPlan(tx: Tx, key: CollectionKey, entry: WatchEntry) {
  const row = await tx.userCollectionStatus.findUnique({
    where: { userId_collectionId: key },
    select: { status: true, scope: true },
  });
  if (row?.status !== "WATCHED") return false;

  const plan =
    row.scope === "CUSTOM" ? await readPlan(tx, key) : new Set<string>();
  if (!isInScope(entry, row.scope, plan)) return false;

  const { count } = await tx.userCollectionStatus.updateMany({
    where: { ...key, status: "WATCHED" },
    data: { status: "WATCHING" },
  });
  return count > 0;
}

export async function setEntryWatched(input: {
  slug: string;
  entry: EntryRef;
  watched: boolean;
}): Promise<TickResult & { reopened: boolean }> {
  const user = await requireCurrentUser();
  const { slug, entry: ref, watched } = input;
  const fail = (error: string) => ({ ...noTicks(error), reopened: false });

  if (typeof slug !== "string" || !slug) return fail(SLUG_REQUIRED);
  if (!isEntryRef(ref)) return fail(NOT_IN_COLLECTION);
  if (typeof watched !== "boolean") return fail("Invalid watch state.");

  return transact<TickResult & { reopened: boolean }>(
    async (tx) => {
      const collection = await loadCollection(tx, slug);
      if (!collection) return fail(NOT_FOUND);
      const entries = buildEntries(collection.media);
      const entry = findEntry(entries, ref);
      if (!entry) return fail(NOT_IN_COLLECTION);

      const progress = await readProgress(tx, user.id, [entry.mediaItemId]);

      if (watched) {
        const ticked = await tick(
          tx,
          user.id,
          rowsToWatch(entry, entries, progress),
          { alsoCheck: collection.id },
        );
        return { error: null, ...ticked, reopened: false };
      }

      await untickEntry(tx, user.id, entry, entries, progress);
      const reopened = await reopenIfInPlan(
        tx,
        { userId: user.id, collectionId: collection.id },
        entry,
      );
      return { error: null, inserted: [], completed: [], reopened };
    },
    fail,
    (result) => [slug, ...result.completed.map((c) => c.slug)],
  );
}

export async function markAllWatched(input: {
  slug: string;
}): Promise<TickResult & { previousStatus: WatchStatus | null }> {
  const user = await requireCurrentUser();
  const { slug } = input;
  const fail = (error: string) => ({
    ...noTicks(error),
    previousStatus: null,
  });

  if (typeof slug !== "string" || !slug) return fail(SLUG_REQUIRED);

  return transact<TickResult & { previousStatus: WatchStatus | null }>(
    async (tx) => {
      const collection = await loadCollection(tx, slug);
      if (!collection) return fail(NOT_FOUND);
      const entries = buildEntries(collection.media);

      const key = { userId: user.id, collectionId: collection.id };
      const row = await tx.userCollectionStatus.findUnique({
        where: { userId_collectionId: key },
        select: { status: true, scope: true },
      });
      const plan = await readPlan(tx, key);
      const inScope = entries.filter((e) =>
        isInScope(e, row?.scope ?? "ALL", plan),
      );
      if (!inScope.length) return fail("No titles in your plan.");

      await tx.userCollectionStatus.upsert({
        where: { userId_collectionId: key },
        update: { status: "WATCHING" },
        create: { ...key, status: "WATCHING", scope: "ALL" },
      });
      const progress = await readProgress(
        tx,
        user.id,
        inScope.map((e) => e.mediaItemId),
      );
      const ticked = await tick(
        tx,
        user.id,
        rowsForEntries(inScope, entries, progress),
        { alsoCheck: collection.id },
      );
      return { error: null, ...ticked, previousStatus: row?.status ?? null };
    },
    fail,
    (result) => [slug, ...result.completed.map((c) => c.slug)],
  );
}

export async function setWatchStatus(input: {
  slug: string;
  status: WatchStatus;
}): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const { slug, status } = input;

  if (typeof slug !== "string" || !slug) return failed(SLUG_REQUIRED);
  if (typeof status !== "string" || !isWatchStatus(status))
    return failed("Invalid watch status.");

  return transact(
    async (tx) => {
      const collection = await loadCollection(tx, slug);
      if (!collection) return failed(NOT_FOUND);

      const key = { userId: user.id, collectionId: collection.id };
      const row = await tx.userCollectionStatus.findUnique({
        where: { userId_collectionId: key },
        select: { scope: true },
      });
      if (!row) return failed(NOT_STARTED);

      if (status === "WATCHED") {
        const complete = await isPlanComplete(
          tx,
          user.id,
          buildEntries(collection.media),
          row.scope,
          await readPlan(tx, key),
        );
        if (!complete)
          return failed("Some titles in your plan are not watched yet.");
      }
      await tx.userCollectionStatus.update({
        where: { userId_collectionId: key },
        data: { status },
      });
      return { error: null };
    },
    failed,
    () => [slug],
  );
}

export async function stopTracking(input: {
  slug: string;
}): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const { slug } = input;

  if (typeof slug !== "string" || !slug) return failed(SLUG_REQUIRED);

  return transact(
    async (tx) => {
      const collection = await tx.collection.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!collection) return failed(NOT_FOUND);

      const key = { userId: user.id, collectionId: collection.id };
      await tx.userCollectionStatus.deleteMany({ where: key });
      await tx.userCollectionPlanItem.deleteMany({ where: key });
      return { error: null };
    },
    failed,
    () => [slug],
  );
}

export async function undoAutoComplete(input: {
  slug: string;
  inserted: ProgressRow[];
  completedSlugs: string[];
  previousStatus?: WatchStatus | null;
}): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const { slug, inserted, completedSlugs, previousStatus } = input;

  if (typeof slug !== "string" || !slug) return failed(SLUG_REQUIRED);
  if (
    !Array.isArray(inserted) ||
    !Array.isArray(completedSlugs) ||
    !completedSlugs.every((s) => typeof s === "string")
  )
    return failed(NOT_IN_COLLECTION);
  if (!inserted.every(isProgressRow)) return failed(NOT_IN_COLLECTION);
  if (previousStatus != null && !isWatchStatus(previousStatus))
    return failed("Invalid watch status.");

  return transact(
    async (tx) => {
      const collection = await tx.collection.findUnique({
        where: { slug },
        select: { id: true, media: { select: { mediaItemId: true } } },
      });
      if (!collection) return failed(NOT_FOUND);
      const ids = new Set(collection.media.map((m) => m.mediaItemId));
      if (!inserted.every((row) => ids.has(row.mediaItemId)))
        return failed(NOT_IN_COLLECTION);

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
      const { deleteOrigin, reopen } = resolveUndo(
        slug,
        completedSlugs,
        previousStatus,
      );
      if (reopen.length)
        await tx.userCollectionStatus.updateMany({
          where: {
            userId: user.id,
            status: "WATCHED",
            collection: { slug: { in: reopen } },
          },
          data: { status: "WATCHING" },
        });
      if (deleteOrigin)
        await tx.userCollectionStatus.deleteMany({
          where: { userId: user.id, collectionId: collection.id },
        });
      return { error: null };
    },
    failed,
    () => [slug, ...completedSlugs],
  );
}
