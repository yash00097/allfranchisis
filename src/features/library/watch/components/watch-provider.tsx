"use client";

import * as Sentry from "@sentry/nextjs";
import { X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useState,
  useTransition,
} from "react";
import { Button } from "@/components/ui/button";
import {
  type TickResult,
  undoAutoComplete,
} from "@/features/library/watch/actions";
import type { WatchStatus } from "@/features/library/watch/rules";

type WatchResult = {
  slug: string;
  // Only Mark all watched sends it, so Undo can restore it.
  previousStatus?: WatchStatus | null;
} & Pick<TickResult, "inserted" | "completed">;

const WatchResultContext = createContext<
  ((result: WatchResult) => void) | null
>(null);

export function useWatchResult() {
  const report = useContext(WatchResultContext);
  if (!report) throw new Error("useWatchResult requires WatchProvider.");
  return report;
}

// Runs a watch action that resolves to its error message, or null on success.
export function useWatchAction() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(
    action: () => Promise<string | null>,
    fallback = "Could not update progress. Please try again.",
  ) {
    setError(null);
    startTransition(async () => {
      try {
        setError(await action());
      } catch (cause) {
        Sentry.captureException(cause);
        setError(fallback);
      }
    });
  }

  return { isPending, error, run };
}

export function ActionError({ message }: { message: string | null }) {
  return message ? (
    <p
      role="alert"
      className="border bg-background p-2 text-sm text-destructive"
    >
      {message}
    </p>
  ) : null;
}

export function WatchProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<WatchResult | null>(null);

  return (
    <WatchResultContext
      value={(result) => {
        if (result.completed.length) setNotice(result);
      }}
    >
      {children}
      {/* Always mounted, so screen readers announce what appears inside. */}
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[calc(100%-2rem)] glass:md:left-(--sidebar-width) glass:md:max-w-[calc(100%-var(--sidebar-width)-2rem)]"
      >
        {notice ? (
          <UndoNotice
            key={notice.completed.map(({ slug }) => slug).join()}
            notice={notice}
            // A newer notice may have arrived while this one was undoing.
            onDismiss={() =>
              setNotice((current) => (current === notice ? null : current))
            }
          />
        ) : null}
      </div>
    </WatchResultContext>
  );
}

function UndoNotice({
  notice: { slug, inserted, completed, previousStatus },
  onDismiss,
}: {
  notice: WatchResult;
  onDismiss: () => void;
}) {
  const { isPending, error, run } = useWatchAction();

  const undo = () =>
    run(async () => {
      const { error } = await undoAutoComplete({
        slug,
        inserted,
        completedSlugs: completed.map((c) => c.slug),
        previousStatus,
      });
      if (!error) onDismiss();
      return error;
    }, "Could not undo. Please try again.");

  return (
    <div className="flex flex-col gap-2 border bg-background p-3 shadow-md glass:p-4">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm">
          Moved to Completed: {completed.map((c) => c.name).join(", ")}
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
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Dismiss"
          onClick={onDismiss}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <ActionError message={error} />
    </div>
  );
}
