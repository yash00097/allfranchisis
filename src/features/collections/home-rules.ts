// Pure /collections home logic. No imports: `node --test` runs this file by type stripping.

export type OrderSource = {
  displayOrder: number;
  groupOrders: number[];
  mediaType: "MOVIE" | "TV";
  title: string;
  releaseYear: number | null;
};

export type CollectionOrderSummary = {
  movieCount: number;
  showCount: number;
  yearStart: number | null;
  yearEnd: number | null;
  firstTitle: string | null;
  firstYear: number | null;
};

// A split show sits in the watch order at its earliest season group.
const effectiveOrder = (source: OrderSource) =>
  source.groupOrders.length
    ? Math.min(...source.groupOrders)
    : source.displayOrder;

export function summarizeOrder(media: OrderSource[]): CollectionOrderSummary {
  const years = media.flatMap((m) =>
    m.releaseYear === null ? [] : [m.releaseYear],
  );
  const first = media.reduce<OrderSource | null>(
    (best, m) => (best && effectiveOrder(best) <= effectiveOrder(m) ? best : m),
    null,
  );
  return {
    movieCount: media.filter((m) => m.mediaType === "MOVIE").length,
    showCount: media.filter((m) => m.mediaType === "TV").length,
    yearStart: years.length ? Math.min(...years) : null,
    yearEnd: years.length ? Math.max(...years) : null,
    firstTitle: first?.title ?? null,
    firstYear: first?.releaseYear ?? null,
  };
}

export function formatYearSpan(start: number | null, end: number | null) {
  if (start === null || end === null) return null;
  return start === end ? `${start}` : `${start}–${end}`;
}

export type Shelf<T> = { title: string; collections: T[] };

export function dedupeShelves<T extends { id: string }>(
  shelves: Shelf<T>[],
  limit: number,
): Shelf<T>[] {
  const shown = new Set<string>();
  return shelves.flatMap(({ title, collections }) => {
    const picked = collections.filter((c) => !shown.has(c.id)).slice(0, limit);
    for (const c of picked) shown.add(c.id);
    return picked.length ? [{ title, collections: picked }] : [];
  });
}

export type CatalogSort = "name" | "titles" | "updated";

export const CATALOG_SORTS: readonly { value: CatalogSort; label: string }[] = [
  { value: "titles", label: "Most titles" },
  { value: "name", label: "A–Z" },
  { value: "updated", label: "Recently updated" },
];

type Sortable = { name: string; _count: { media: number }; updatedAt: Date };

const byName = (a: Sortable, b: Sortable) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

const COMPARE: Record<CatalogSort, (a: Sortable, b: Sortable) => number> = {
  name: byName,
  titles: (a, b) => b._count.media - a._count.media || byName(a, b),
  updated: (a, b) =>
    b.updatedAt.getTime() - a.updatedAt.getTime() || byName(a, b),
};

export function sortCollections<T extends Sortable>(
  collections: T[],
  sort: CatalogSort,
): T[] {
  return [...collections].sort(COMPARE[sort]);
}

// The most-voted title is the most recognisable face of a collection.
export function mostVotedBackdrop(
  items: { backdropPath: string | null; voteCount: number | null }[],
): string | null {
  let best: { backdropPath: string; votes: number } | null = null;
  for (const { backdropPath, voteCount } of items) {
    const votes = voteCount ?? 0;
    if (backdropPath && (!best || votes > best.votes)) {
      best = { backdropPath, votes };
    }
  }
  return best?.backdropPath ?? null;
}
