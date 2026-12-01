"use client";

import { cn } from "cn";
import { Check, Circle } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setEntryWatched } from "@/features/library/progress/actions";
import type { EntryRef, ProgressRow } from "@/features/library/progress/rules";

export type AutoCompleteResult = {
  inserted: ProgressRow[];
  completed: { slug: string; name: string }[];
};

export function WatchedToggle({
  slug,
  entry,
  title,
  watched,
  onCompleted,
}: {
  slug: string;
  entry: EntryRef;
  title: string;
  watched: boolean;
  onCompleted: (result: AutoCompleteResult) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      try {
        const { error, inserted, completed } = await setEntryWatched({
          slug,
          entry,
          watched: !watched,
        });
        setError(error);
        if (!error && completed.length) onCompleted({ inserted, completed });
      } catch {
        setError("Could not update progress. Please try again.");
      }
    });
  }

  return (
    <div className="absolute top-2 right-2 z-10 flex w-44 max-w-[calc(100%-1rem)] flex-col items-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className={cn(
          "size-11 bg-background/90 dark:bg-background/90 dark:hover:bg-muted",
          watched
            ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 dark:bg-primary dark:hover:bg-primary/90"
            : "text-muted-foreground hover:text-foreground",
        )}
        aria-label={`Mark watched: ${title}`}
        title={watched ? "Watched" : "Mark watched"}
        aria-pressed={watched}
        aria-busy={isPending}
        disabled={isPending}
        onClick={toggle}
      >
        {watched ? <Check aria-hidden="true" /> : <Circle aria-hidden="true" />}
      </Button>
      {error ? (
        <p
          role="alert"
          className="w-full border bg-background p-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
