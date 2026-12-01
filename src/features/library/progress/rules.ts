export const WHOLE_TITLE = -1;
export const WATCH_SCOPES = ["ALL", "RECOMMENDED", "CUSTOM"] as const;
export type WatchScope = (typeof WATCH_SCOPES)[number];

export const isWatchScope = (value: string): value is WatchScope =>
  (WATCH_SCOPES as readonly string[]).includes(value);

export type EntryRef = { mediaItemId: string; seasonNumbers: number[] | null };
export type WatchEntry = EntryRef & {
  key: string;
  groupId: string | null;
  displayOrder: number;
  isRecommended: boolean;
};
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
export type ProgressRow = { mediaItemId: string; seasonNumber: number };
export type ProgressSummary = {
  done: number;
  total: number;
  complete: boolean;
  nextUp: WatchEntry | null;
  inScopeKeys: Set<string>;
  doneKeys: Set<string>;
};

const sorted = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

export const entryKey = ({ mediaItemId, seasonNumbers }: EntryRef) =>
  `${mediaItemId}:${seasonNumbers ? sorted(seasonNumbers).join(".") : "whole"}`;

export const rowKey = ({ mediaItemId, seasonNumber }: ProgressRow) =>
  `${mediaItemId}:${seasonNumber}`;

const wholeKey = (mediaItemId: string) =>
  rowKey({ mediaItemId, seasonNumber: WHOLE_TITLE });

export function buildEntries(media: EntrySource[]): WatchEntry[] {
  return media
    .flatMap<WatchEntry>(
      ({ mediaItemId, displayOrder, isRecommended, seasonGroups }) =>
        seasonGroups.length
          ? seasonGroups.map((group) => {
              const ref = {
                mediaItemId,
                seasonNumbers: sorted(group.seasons.map((s) => s.seasonNumber)),
              };
              return {
                ...ref,
                key: entryKey(ref),
                groupId: group.id,
                displayOrder: group.displayOrder,
                isRecommended,
              };
            })
          : [
              {
                mediaItemId,
                seasonNumbers: null,
                key: entryKey({ mediaItemId, seasonNumbers: null }),
                groupId: null,
                displayOrder,
                isRecommended,
              },
            ],
    )
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function findEntry(entries: WatchEntry[], ref: EntryRef) {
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

export function summarizeProgress({
  entries,
  scope,
  plan,
  progress,
}: {
  entries: WatchEntry[];
  scope: WatchScope;
  plan: Set<string>;
  progress: Set<string>;
}): ProgressSummary {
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

export const newRows = (rows: ProgressRow[], progress: Set<string>) =>
  rows.filter((row) => !progress.has(rowKey(row)));

export function formatSeasonLabel(seasonNumbers: number[]) {
  return seasonNumbers.length === 1
    ? seasonNumbers[0] === 0
      ? "Specials"
      : `Season ${seasonNumbers[0]}`
    : `Seasons ${Math.min(...seasonNumbers)}-${Math.max(...seasonNumbers)}`;
}
