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
          ? "absolute top-2 right-2 z-10 w-44 max-w-[calc(100%-1rem)] items-end"
          : "items-start",
      )}
    >
      <Button
        type="button"
        variant="outline"
        size={overlay ? "icon" : "lg"}
        className={
          overlay
            ? cn(
                "size-11 bg-background/90 dark:bg-background/90 dark:hover:bg-muted",
                watched
                  ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 dark:bg-primary dark:hover:bg-primary/90"
                  : "text-muted-foreground hover:text-foreground",
              )
            : "h-11 px-4"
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
