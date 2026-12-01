"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { undoAutoComplete } from "@/features/library/progress/actions";
import type { AutoCompleteResult } from "@/features/library/components/watched-toggle";

export function AutoCompleteNotice({
  slug,
  notice,
  onDismiss,
}: {
  slug: string;
  notice: AutoCompleteResult | null;
  onDismiss: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!notice) return null;

  function undo() {
    if (!notice) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await undoAutoComplete({
          slug,
          inserted: notice.inserted,
          completedSlugs: notice.completed.map((c) => c.slug),
        });
        if (result.error) setError(result.error);
        else onDismiss();
      } catch {
        setError("Could not undo. Please try again.");
      }
    });
  }

  return (
    <div role="status" className="flex flex-col gap-2 border p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Moved to Completed: {notice.completed.map((c) => c.name).join(", ")}
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          aria-busy={isPending}
          disabled={isPending}
          onClick={undo}
        >
          Undo
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
