"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { AutoCompleteNotice } from "@/features/library/components/auto-complete-notice";
import {
  type AutoCompleteResult,
  WatchedToggle,
} from "@/features/library/components/watched-toggle";
import type { WatchingRow } from "@/features/library/progress/queries";

type Row = WatchingRow & { coverSrc: string | null };

export function WatchingList({ rows }: { rows: Row[] }) {
  // Lives here, not in a card: a completed collection leaves the list on refresh.
  const [notice, setNotice] = useState<{
    slug: string;
    result: AutoCompleteResult;
  } | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <AutoCompleteNotice
        slug={notice?.slug ?? ""}
        notice={notice?.result ?? null}
        onDismiss={() => setNotice(null)}
      />
      {rows.length ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <WatchingCard
              key={row.collection.id}
              row={row}
              onCompleted={setNotice}
            />
          ))}
        </div>
      ) : (
        <Empty className="min-h-64 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>Nothing in progress</EmptyTitle>
            <EmptyDescription>
              Open a collection and mark it as In Progress to see it here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}

function WatchingCard({
  row: {
    collection,
    summary,
    coverSrc,
    nextUpTitle,
    nextUpSeasonLabel,
    nextUpHref,
    nextUpRef,
  },
  onCompleted,
}: {
  row: Row;
  onCompleted: (notice: { slug: string; result: AutoCompleteResult }) => void;
}) {
  const href = `/collections/${collection.slug}`;
  const nextUpText = [nextUpTitle, nextUpSeasonLabel]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="flex gap-4">
      <Link
        href={href}
        prefetch
        aria-label={collection.name}
        className="aspect-[2/3] w-28 shrink-0 self-start overflow-hidden bg-muted outline-none ring-1 ring-foreground/10 transition-[box-shadow] hover:ring-foreground/40 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            loading="lazy"
            decoding="async"
            alt=""
            className="size-full object-contain"
          />
        ) : (
          <span className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
            No cover image
          </span>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-lg leading-snug font-medium">
            <Link href={href} prefetch className="hover:text-primary">
              {collection.name}
            </Link>
          </h2>
          {summary.total ? (
            <>
              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                {summary.done} / {summary.total}
              </p>
              <Progress
                aria-label={`Progress: ${collection.name}`}
                value={summary.done}
                max={summary.total}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No titles in your plan
            </p>
          )}
        </div>
        {summary.total ? (
          nextUpRef && nextUpHref ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">
                <span className="text-muted-foreground">Next up: </span>
                <Link href={nextUpHref} className="hover:text-primary">
                  {nextUpText}
                </Link>
              </p>
              <WatchedToggle
                slug={collection.slug}
                entry={nextUpRef}
                title={nextUpText}
                watched={false}
                onCompleted={(result) =>
                  onCompleted({ slug: collection.slug, result })
                }
              />
            </div>
          ) : null
        ) : (
          <Link
            href={href}
            className="flex h-11 w-fit items-center border px-4 text-sm hover:bg-muted"
          >
            Edit plan
          </Link>
        )}
      </div>
    </article>
  );
}
