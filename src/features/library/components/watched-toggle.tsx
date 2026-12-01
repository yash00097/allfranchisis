"use client";

import { cn } from "cn";
import { Check } from "lucide-react";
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
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className={cn(
          "h-11 w-full bg-background dark:bg-background dark:hover:bg-muted",
          watched && "text-primary hover:text-primary",
        )}
        aria-label={`Mark watched: ${title}`}
        aria-pressed={watched}
        aria-busy={isPending}
        disabled={isPending}
        onClick={toggle}
      >
        {watched ? <Check aria-hidden="true" /> : null}
        {watched ? "Watched" : "Mark watched"}
      </Button>
      {error ? (
        <p
          role="alert"
          className="border bg-background p-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
