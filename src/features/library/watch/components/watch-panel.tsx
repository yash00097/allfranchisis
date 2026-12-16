"use client";

import { SignInButton } from "@clerk/nextjs";
import { cn } from "cn";
import { Ellipsis } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { markAllWatched, stopTracking } from "@/features/library/watch/actions";
import { PlanDialog } from "@/features/library/watch/components/plan-dialog";
import { StateAction } from "@/features/library/watch/components/state-action";
import {
  ActionError,
  useWatchAction,
  useWatchResult,
} from "@/features/library/watch/components/watch-provider";
import {
  WATCH_STATUS_LABELS,
  type WatchView,
} from "@/features/library/watch/rules";

const bandClass =
  "flex items-start justify-between gap-4 border border-foreground/10 p-4";
const headingClass = "font-heading text-lg font-medium";

export function WatchPanel({
  view,
  isSignedIn,
}: {
  view: WatchView | null;
  isSignedIn: boolean;
}) {
  if (isSignedIn && view) return <Tracker view={view} />;

  return (
    <section aria-label="Watch tracking" className={bandClass}>
      <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <SignInButton mode="modal">
          <button
            type="button"
            className="h-11 text-foreground underline underline-offset-4 transition-colors hover:text-primary"
          >
            Sign in
          </button>
        </SignInButton>{" "}
        to track your progress
      </p>
    </section>
  );
}

function Tracker({ view }: { view: WatchView }) {
  const { slug, status, done, total } = view;
  // Dialog state lives above the state branches: an action can change the
  // state while its dialog is still showing the result.
  const [planMode, setPlanMode] = useState<"start" | "edit">("start");
  const [planOpen, setPlanOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const stop = useWatchAction();

  function openPlan(mode: "start" | "edit") {
    setPlanMode(mode);
    setPlanOpen(true);
  }

  return (
    <section aria-label="Watch tracking" className={bandClass}>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {status ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className={headingClass}>{WATCH_STATUS_LABELS[status]}</h2>
              {total ? (
                <>
                  <span className="font-mono text-sm tabular-nums">
                    {done} / {total}
                  </span>
                  <Progress
                    aria-label="Watch progress"
                    value={done}
                    max={total}
                    className="w-48"
                  />
                </>
              ) : null}
            </div>
            <StateAction
              view={view}
              layout="panel"
              onEditPlan={() => openPlan("edit")}
            />
          </>
        ) : (
          <>
            <h2 className={headingClass}>Track this collection</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                size="lg"
                className="h-11 px-4"
                onClick={() => openPlan("start")}
              >
                Start watching
              </Button>
              {total ? (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-11 px-4"
                  onClick={() => setConfirmOpen(true)}
                >
                  I've seen it all
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
      {status ? (
        <div className="flex flex-col items-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="More watch options"
              aria-busy={stop.isPending}
              disabled={stop.isPending}
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "size-11",
              )}
            >
              <Ellipsis aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44">
              <DropdownMenuItem
                className="min-h-11"
                onClick={() => openPlan("edit")}
              >
                Edit plan
              </DropdownMenuItem>
              {done < total ? (
                <DropdownMenuItem
                  className="min-h-11"
                  onClick={() => setConfirmOpen(true)}
                >
                  Mark all watched
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                className="min-h-11"
                onClick={() =>
                  stop.run(async () => (await stopTracking({ slug })).error)
                }
              >
                Stop tracking
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ActionError message={stop.error} />
        </div>
      ) : null}
      <PlanDialog
        slug={slug}
        mode={planMode}
        options={view.planOptions}
        // Without a status the view's scope and keys cover every title.
        scope={status ? view.scope : null}
        selectedKeys={status ? view.selectedKeys : []}
        open={planOpen}
        onOpenChange={setPlanOpen}
      />
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <MarkAllConfirm
            slug={slug}
            total={total}
            tracking={status !== null}
            onDone={() => setConfirmOpen(false)}
          />
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function MarkAllConfirm({
  slug,
  total,
  tracking,
  onDone,
}: {
  slug: string;
  total: number;
  tracking: boolean;
  onDone: () => void;
}) {
  const { isPending, error, run } = useWatchAction();
  const report = useWatchResult();

  const confirm = () =>
    run(async () => {
      const { error, ...result } = await markAllWatched({ slug });
      report({ slug, ...result });
      if (!error) onDone();
      return error;
    });

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Mark all watched</AlertDialogTitle>
        <AlertDialogDescription>
          Mark all {total} {total === 1 ? "title" : "titles"}
          {tracking ? " in your plan" : ""} as watched? This also marks them
          watched in other collections.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <ActionError message={error} />
      <AlertDialogFooter>
        <AlertDialogCancel className="h-11 px-4">Cancel</AlertDialogCancel>
        <AlertDialogAction
          type="button"
          className="h-11 px-4"
          aria-busy={isPending}
          disabled={isPending}
          onClick={confirm}
        >
          Mark all watched
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
