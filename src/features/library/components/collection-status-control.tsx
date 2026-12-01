import { SignInButton } from "@clerk/nextjs";
import { cn } from "cn";
import { setCollectionStatus } from "@/features/library/actions";
import { buttonVariants } from "@/components/ui/button";
import {
  type PlanOption,
  WatchPlanDialog,
} from "@/features/library/components/watch-plan-dialog";
import type { WatchScope } from "@/features/library/progress/rules";
import {
  WATCH_STATUS_LABELS,
  type WatchStatus,
} from "@/features/library/watch-status/types";

type CollectionStatusControlProps = {
  slug: string;
  status: WatchStatus | null;
  isSignedIn: boolean;
  options: PlanOption[];
  scope: WatchScope | null;
  selectedKeys: string[];
};

export function CollectionStatusControl({
  slug,
  status,
  isSignedIn,
  options,
  scope,
  selectedKeys,
}: CollectionStatusControlProps) {
  if (!isSignedIn) {
    return (
      <p className="flex h-11 items-center gap-1 text-sm text-muted-foreground">
        <SignInButton mode="modal">
          <button
            type="button"
            className="text-foreground underline underline-offset-4 transition-colors hover:text-primary"
          >
            Sign in
          </button>
        </SignInButton>{" "}
        to track this collection
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <WatchPlanDialog
        slug={slug}
        options={options}
        scope={scope}
        selectedKeys={selectedKeys}
        trigger="start"
        pressed={status === "WATCHING"}
      />
      <form
        action={setCollectionStatus}
        aria-label="Watch status"
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="slug" value={slug} />
        <button
          type="submit"
          name="status"
          value="WATCHED"
          aria-pressed={status === "WATCHED"}
          className={cn(
            buttonVariants({
              variant: status === "WATCHED" ? "default" : "outline",
              size: "lg",
            }),
            "h-11 px-4",
          )}
        >
          {WATCH_STATUS_LABELS.WATCHED}
        </button>
        {status ? (
          <button
            type="submit"
            name="status"
            value="NONE"
            className={cn(
              buttonVariants({ variant: "ghost", size: "lg" }),
              "h-11 px-4 text-muted-foreground",
            )}
          >
            Remove
          </button>
        ) : null}
      </form>
    </div>
  );
}
