"use client";

import { cn } from "cn";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setEntryWatched } from "@/features/library/watch/actions";
import {
  ActionError,
  useWatchAction,
  useWatchResult,
} from "@/features/library/watch/components/watch-provider";
import type { EntryRef } from "@/features/library/watch/rules";

export function TickButton({
  slug,
  entry,
  label,
  watched,
  variant,
}: {
  slug: string;
  entry: EntryRef;
  label: string;
  watched: boolean;
  // "overlay" sits on a poster, so its parent must be `relative`.
  variant: "overlay" | "button";
}) {
  const { isPending, error, run } = useWatchAction();
  const report = useWatchResult();
  const overlay = variant === "overlay";

  const toggle = () =>
    run(async () => {
      const { error, inserted, completed } = await setEntryWatched({
        slug,
        entry,
        watched: !watched,
      });
      report({ slug, inserted, completed });
      return error;
    });

  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        overlay
          ? "absolute top-4 right-4 z-10 w-44 max-w-[calc(100%-2rem)] items-end"
          : "items-start",
      )}
    >
      <Button
        type="button"
        variant="outline"
        size={overlay ? "icon-lg" : "lg"}
        className={
          overlay
            ? watched
              ? "border-primary! bg-primary! text-primary-foreground"
              : // `!` beats the outline variant's thinner glass, unreadable over bright posters.
                "glass-popup! text-muted-foreground hover:text-foreground"
            : undefined
        }
        aria-label={`Mark watched: ${label}`}
        title={overlay ? (watched ? "Watched" : "Mark watched") : undefined}
        aria-pressed={watched}
        aria-busy={isPending}
        disabled={isPending}
        onClick={toggle}
      >
        {!overlay ? (
          "Mark watched"
        ) : watched ? (
          <Check aria-hidden="true" />
        ) : (
          <Circle aria-hidden="true" />
        )}
      </Button>
      <ActionError message={error} />
    </div>
  );
}
