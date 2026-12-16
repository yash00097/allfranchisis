export const WHOLE_TITLE = -1;

export const WATCH_STATUSES = ["WATCHING", "WATCHED"] as const;
export type WatchStatus = (typeof WATCH_STATUSES)[number];
export const isWatchStatus = (value: string): value is WatchStatus =>
  (WATCH_STATUSES as readonly string[]).includes(value);
export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  WATCHING: "In Progress",
  WATCHED: "Completed",
};

export const WATCH_SCOPES = ["ALL", "RECOMMENDED", "CUSTOM"] as const;
export type WatchScope = (typeof WATCH_SCOPES)[number];
export const isWatchScope = (value: string): value is WatchScope =>
  (WATCH_SCOPES as readonly string[]).includes(value);

export type EntryRef = { mediaItemId: string; seasonNumbers: number[] | null };
export type ProgressRow = { mediaItemId: string; seasonNumber: number };
export type EntrySource = {
  mediaItemId: string;
  displayOrder: number;
  isRecommended: boolean;
  seasonGroups: {
    id: string;
    displayOrder: number;
    seasons: { seasonNumber: number }[];
  }[];
};
export type TitledSource = EntrySource & {
  mediaItem: { title: string; tmdbId: number; mediaType: "MOVIE" | "TV" };
};
export type WatchEntry<T extends EntrySource = EntrySource> = EntryRef & {
  key: string;
  displayOrder: number;
  isRecommended: boolean;
  seasonLabel: string | null;
  source: T;
};
export type WatchState =
  | "NONE"
  | "IN_PROGRESS"
  | "PLAN_FINISHED"
  | "EMPTY_PLAN"
  | "COMPLETED"
  | "COMPLETED_NEW_TITLES";
export type NextUp = {
  key: string;
  ref: EntryRef;
  label: string;
  href: string;
};
export type EntryWatch = {
  ref: EntryRef;
  label: string;
  inPlan: boolean;
  watched: boolean;
};
export type PlanOption = {
  key: string;
  ref: EntryRef;
  label: string;
  isRecommended: boolean;
};
export type WatchView = {
  slug: string;
  status: WatchStatus | null;
  scope: WatchScope;
  state: WatchState;
  done: number;
  total: number;
  nextUp: NextUp | null;
  entries: Record<string, EntryWatch>;
  planOptions: PlanOption[];
  selectedKeys: string[];
};

const sorted = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

export const entryKey = ({ mediaItemId, seasonNumbers }: EntryRef) =>
  `${mediaItemId}:${seasonNumbers ? sorted(seasonNumbers).join(".") : "whole"}`;

export const rowKey = ({ mediaItemId, seasonNumber }: ProgressRow) =>
  `${mediaItemId}:${seasonNumber}`;

export const keySet = (rows: ProgressRow[]) => new Set(rows.map(rowKey));

const wholeKey = (mediaItemId: string) =>
  rowKey({ mediaItemId, seasonNumber: WHOLE_TITLE });

export function buildEntries<T extends EntrySource>(
  media: T[],
): WatchEntry<T>[] {
  const toEntry = (
    source: T,
    seasonNumbers: number[] | null,
    displayOrder: number,
  ): WatchEntry<T> => {
    const { mediaItemId, isRecommended } = source;
    return {
      mediaItemId,
      seasonNumbers,
      key: entryKey({ mediaItemId, seasonNumbers }),
      displayOrder,
      isRecommended,
      seasonLabel: seasonNumbers?.length
        ? formatSeasonLabel(seasonNumbers)
        : null,
      source,
    };
  };
  return media
    .flatMap((source) =>
      source.seasonGroups.length
        ? source.seasonGroups.map((group) =>
            toEntry(
              source,
              sorted(group.seasons.map((s) => s.seasonNumber)),
              group.displayOrder,
            ),
          )
        : [toEntry(source, null, source.displayOrder)],
    )
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function findEntry<T extends EntrySource>(
  entries: WatchEntry<T>[],
  ref: EntryRef,
) {
  const key = entryKey(ref);
  return entries.find((entry) => entry.key === key) ?? null;
}

export function isEntryDone(entry: EntryRef, progress: Set<string>) {
  const { mediaItemId, seasonNumbers } = entry;
  if (progress.has(wholeKey(mediaItemId))) return true;
  return (
    !!seasonNumbers?.length &&
    seasonNumbers.every((seasonNumber) =>
      progress.has(rowKey({ mediaItemId, seasonNumber })),
    )
  );
}

export function isInScope(
  entry: WatchEntry,
  scope: WatchScope,
  plan: Set<string>,
) {
  if (scope === "ALL") return true;
  if (scope === "RECOMMENDED") return entry.isRecommended;
  const { mediaItemId, seasonNumbers } = entry;
  if (plan.has(wholeKey(mediaItemId))) return true;
  if (!seasonNumbers)
    return [...plan].some((k) => k.startsWith(`${mediaItemId}:`));
  return seasonNumbers.some((seasonNumber) =>
    plan.has(rowKey({ mediaItemId, seasonNumber })),
  );
}

export function summarize<T extends EntrySource = EntrySource>({
  entries,
  scope,
  plan,
  progress,
}: {
  entries: WatchEntry<T>[];
  scope: WatchScope;
  plan: Set<string>;
  progress: Set<string>;
}) {
  const scoped = entries.filter((entry) => isInScope(entry, scope, plan));
  const doneKeys = new Set(
    entries.filter((entry) => isEntryDone(entry, progress)).map((e) => e.key),
  );
  const done = scoped.filter((entry) => doneKeys.has(entry.key)).length;
  return {
    done,
    total: scoped.length,
    complete: scoped.length > 0 && done === scoped.length,
    nextUp: scoped.find((entry) => !doneKeys.has(entry.key)) ?? null,
    inScopeKeys: new Set(scoped.map((entry) => entry.key)),
    doneKeys,
  };
}

export function rowsToWatch(
  entry: WatchEntry,
  entries: WatchEntry[],
  progress: Set<string>,
): ProgressRow[] {
  const { mediaItemId, seasonNumbers } = entry;
  if (!seasonNumbers) return [{ mediaItemId, seasonNumber: WHOLE_TITLE }];
  const rows = seasonNumbers.map((seasonNumber) => ({
    mediaItemId,
    seasonNumber,
  }));
  const othersDone = entries
    .filter((e) => e.mediaItemId === mediaItemId && e.key !== entry.key)
    .every((e) => isEntryDone(e, progress));
  return othersDone
    ? [...rows, { mediaItemId, seasonNumber: WHOLE_TITLE }]
    : rows;
}

export function rowsToUnwatch({ mediaItemId, seasonNumbers }: EntryRef) {
  return {
    mediaItemId,
    seasonNumbers: seasonNumbers
      ? [...seasonNumbers, WHOLE_TITLE]
      : ("all" as const),
  };
}

export const planRows = (entries: EntryRef[]): ProgressRow[] =>
  entries.flatMap(({ mediaItemId, seasonNumbers }) =>
    (seasonNumbers ?? [WHOLE_TITLE]).map((seasonNumber) => ({
      mediaItemId,
      seasonNumber,
    })),
  );

export function rowsForEntries(
  selected: WatchEntry[],
  all: WatchEntry[],
  progress: Set<string>,
): ProgressRow[] {
  const keys = new Set(selected.map((entry) => entry.key));
  const whole = [...new Set(selected.map((entry) => entry.mediaItemId))]
    .filter((id) =>
      all.every(
        (e) =>
          e.mediaItemId !== id || keys.has(e.key) || isEntryDone(e, progress),
      ),
    )
    .map((mediaItemId) => ({ mediaItemId, seasonNumber: WHOLE_TITLE }));
  const rows = [...planRows(selected), ...whole];
  return [...new Map(rows.map((row) => [rowKey(row), row])).values()];
}

export const newRows = (rows: ProgressRow[], progress: Set<string>) =>
  rows.filter((row) => !progress.has(rowKey(row)));

export function formatSeasonLabel(seasonNumbers: number[]) {
  return seasonNumbers.length === 1
    ? seasonNumbers[0] === 0
      ? "Specials"
      : `Season ${seasonNumbers[0]}`
    : `Seasons ${Math.min(...seasonNumbers)}-${Math.max(...seasonNumbers)}`;
}

export function deriveState(
  status: WatchStatus | null,
  done: number,
  total: number,
): WatchState {
  if (!status) return "NONE";
  if (status === "WATCHED")
    return done < total ? "COMPLETED_NEW_TITLES" : "COMPLETED";
  if (total === 0) return "EMPTY_PLAN";
  return done === total ? "PLAN_FINISHED" : "IN_PROGRESS";
}

// What Undo does to statuses. `previousStatus` is what `slug` had before the
// action; absent (a single tick) reopens it like every other collection.
export function resolveUndo(
  slug: string,
  completedSlugs: string[],
  previousStatus?: WatchStatus | null,
) {
  const keepOrigin = previousStatus === null || previousStatus === "WATCHED";
  return {
    deleteOrigin: previousStatus === null,
    reopen: keepOrigin
      ? completedSlugs.filter((s) => s !== slug)
      : completedSlugs,
  };
}

// The view goes to client components: copy the ref so `source` stays behind.
const toRef = ({ mediaItemId, seasonNumbers }: EntryRef): EntryRef => ({
  mediaItemId,
  seasonNumbers,
});

const toLabel = ({ source, seasonLabel }: WatchEntry<TitledSource>) =>
  seasonLabel
    ? `${source.mediaItem.title} · ${seasonLabel}`
    : source.mediaItem.title;

function toNextUp(slug: string, entry: WatchEntry<TitledSource>): NextUp {
  const { mediaType, tmdbId } = entry.source.mediaItem;
  const season = entry.seasonNumbers?.length
    ? `?season=${entry.seasonNumbers[0]}`
    : "";
  return {
    key: entry.key,
    ref: toRef(entry),
    label: toLabel(entry),
    href: `/collections/${slug}/media/${mediaType.toLowerCase()}/${tmdbId}${season}`,
  };
}

export function buildWatchView({
  slug,
  entries,
  status,
  scope,
  plan,
  progress,
}: {
  slug: string;
  entries: WatchEntry<TitledSource>[];
  status: WatchStatus | null;
  scope: WatchScope;
  plan: Set<string>;
  progress: Set<string>;
}): WatchView {
  const { done, total, nextUp, inScopeKeys, doneKeys } = summarize({
    entries,
    scope,
    plan,
    progress,
  });
  return {
    slug,
    status,
    scope,
    state: deriveState(status, done, total),
    done,
    total,
    nextUp: nextUp && toNextUp(slug, nextUp),
    // D11: without a status there are no per-entry ticks.
    entries: status
      ? Object.fromEntries(
          entries.map((entry) => [
            entry.key,
            {
              ref: toRef(entry),
              label: toLabel(entry),
              inPlan: inScopeKeys.has(entry.key),
              watched: doneKeys.has(entry.key),
            },
          ]),
        )
      : {},
    planOptions: entries.map((entry) => ({
      key: entry.key,
      ref: toRef(entry),
      label: toLabel(entry),
      isRecommended: entry.isRecommended,
    })),
    selectedKeys: [...inScopeKeys],
  };
}

export const isEntryRef = (value: unknown): value is EntryRef => {
  if (typeof value !== "object" || value === null) return false;
  const { mediaItemId, seasonNumbers } = value as Partial<EntryRef>;
  return (
    typeof mediaItemId === "string" &&
    (seasonNumbers === null ||
      (Array.isArray(seasonNumbers) &&
        seasonNumbers.every((n) => Number.isInteger(n))))
  );
};

export const isProgressRow = (value: unknown): value is ProgressRow => {
  if (typeof value !== "object" || value === null) return false;
  const { mediaItemId, seasonNumber } = value as Partial<ProgressRow>;
  return (
    typeof mediaItemId === "string" &&
    Number.isInteger(seasonNumber) &&
    (seasonNumber as number) >= WHOLE_TITLE
  );
};
