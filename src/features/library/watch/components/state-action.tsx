"use client";

import { cn } from "cn";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { setWatchStatus } from "@/features/library/watch/actions";
import { TickButton } from "@/features/library/watch/components/tick-button";
import {
  ActionError,
  useWatchAction,
} from "@/features/library/watch/components/watch-provider";
import type { WatchStatus, WatchView } from "@/features/library/watch/rules";

export function StateAction({
  view: { slug, state, nextUp, done, total },
  layout,
  onEditPlan,
}: {
  view: Pick<WatchView, "slug" | "state" | "nextUp" | "done" | "total">;
  layout: "panel" | "card";
  onEditPlan?: () => void;
}) {
  const row = cn(
    "flex gap-3 glass:gap-4",
    layout === "panel" ? "flex-wrap items-center" : "flex-col items-start",
  );

  if (state === "IN_PROGRESS")
    return nextUp ? (
      <div className={row}>
        <p className="text-sm">
          <span className="text-muted-foreground">Next up: </span>
          <Link
            href={nextUp.href}
            className="hover:text-primary glass:decoration-primary glass:underline-offset-4 glass:hover:text-foreground glass:hover:underline"
          >
            {nextUp.label}
          </Link>
        </p>
        <TickButton
          slug={slug}
          entry={nextUp.ref}
          label={nextUp.label}
          watched={false}
          variant="button"
        />
      </div>
    ) : null;

  if (state === "PLAN_FINISHED")
    return (
      <div className={row}>
        <p className="text-sm">Every title in your plan is watched</p>
        <StatusButton key="WATCHED" slug={slug} status="WATCHED">
          Mark completed
        </StatusButton>
      </div>
    );

  if (state === "EMPTY_PLAN")
    return (
      <div className={row}>
        <p className="text-sm text-muted-foreground">No titles in your plan</p>
        {layout === "card" ? (
          <Link
            href={`/collections/${slug}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-11 px-4",
            )}
          >
            Edit plan
          </Link>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 px-4"
            onClick={onEditPlan}
          >
            Edit plan
          </Button>
        )}
      </div>
    );

  if (state === "COMPLETED")
    return <p className="text-sm text-muted-foreground">Finished</p>;

  if (state === "COMPLETED_NEW_TITLES") {
    const added = total - done;
    return (
      <div className={row}>
        <p className="text-sm">
          {added} new {added === 1 ? "title" : "titles"} since you finished
        </p>
        <StatusButton key="WATCHING" slug={slug} status="WATCHING">
          Continue watching
        </StatusButton>
      </div>
    );
  }

  return null;
}

function StatusButton({
  slug,
  status,
  children,
}: {
  slug: string;
  status: WatchStatus;
  children: string;
}) {
  const { isPending, error, run } = useWatchAction();

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 px-4"
        aria-busy={isPending}
        disabled={isPending}
        onClick={() =>
          run(async () => (await setWatchStatus({ slug, status })).error)
        }
      >
        {children}
      </Button>
      <ActionError message={error} />
    </div>
  );
}
