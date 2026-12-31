"use client";

import { useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type BrowserCollection,
  CollectionGrid,
} from "@/features/collections/components/collection-browser";
import {
  CATALOG_SORTS,
  type CatalogSort,
  sortCollections,
} from "@/features/collections/home-rules";

const lazy = () => "lazy" as const;

export function CollectionCatalog({
  collections,
}: {
  collections: (BrowserCollection & { updatedAt: Date })[];
}) {
  const [sort, setSort] = useState<CatalogSort>("titles");
  const sorted = useMemo(
    () => sortCollections(collections, sort),
    [collections, sort],
  );

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="flex items-baseline gap-2 font-heading text-2xl font-medium">
          All collections
          <span className="font-mono text-sm text-muted-foreground tabular-nums">
            {collections.length}
          </span>
        </h2>
        <Select
          value={sort}
          onValueChange={(value) => value && setSort(value as CatalogSort)}
        >
          <SelectTrigger
            aria-label="Sort collections"
            className="min-w-44 gap-2 border-(--glass-line) px-4 py-2 glass-control data-[size=default]:h-10 dark:bg-(--glass-bg-strong) dark:hover:bg-(--glass-bg-strong)"
          >
            <SelectValue>
              {(value: CatalogSort) =>
                CATALOG_SORTS.find((option) => option.value === value)?.label
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            {CATALOG_SORTS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <CollectionGrid collections={sorted} priority={lazy} />
    </section>
  );
}
