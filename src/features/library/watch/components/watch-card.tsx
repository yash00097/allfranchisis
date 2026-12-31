"use client";

import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import { StateAction } from "@/features/library/watch/components/state-action";
import type { WatchCardData } from "@/features/library/watch/queries";

export function WatchCard({ card }: { card: WatchCardData }) {
  const { slug, name, coverSrc, done, total } = card;
  const href = `/collections/${slug}`;

  return (
    <article className="flex gap-4 glass:h-full glass:p-4 glass:glass-tile">
      <Link
        href={href}
        prefetch
        aria-label={name}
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
      <div className="flex min-w-0 flex-1 flex-col gap-3 glass:gap-4">
        <div className="flex flex-col gap-1 glass:gap-2">
          <h2 className="font-heading text-lg leading-snug font-medium">
            <Link
              href={href}
              prefetch
              className="hover:text-primary glass:decoration-primary glass:underline-offset-4 glass:hover:text-foreground glass:hover:underline"
            >
              {name}
            </Link>
          </h2>
          {total ? (
            <>
              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                {done} / {total}
              </p>
              <Progress
                aria-label={`Progress: ${name}`}
                value={done}
                max={total}
              />
            </>
          ) : null}
        </div>
        <StateAction view={card} layout="card" />
      </div>
    </article>
  );
}
