"use client";

import { cn } from "cn";
import { useState, useTransition } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  editWatchPlan,
  saveWatchPlan,
} from "@/features/library/progress/actions";
import {
  type EntryRef,
  isWatchScope,
  type WatchScope,
} from "@/features/library/progress/rules";
import { WATCH_STATUS_LABELS } from "@/features/library/watch-status/types";

export type PlanOption = EntryRef & {
  key: string;
  title: string;
  seasonLabel: string | null;
  isRecommended: boolean;
};

const rowClass = "flex min-h-11 cursor-pointer items-center gap-3";

export function WatchPlanDialog({
  slug,
  options,
  scope,
  selectedKeys,
  trigger,
  pressed,
}: {
  slug: string;
  options: PlanOption[];
  scope: WatchScope | null;
  selectedKeys: string[];
  trigger: "start" | "edit";
  pressed?: boolean;
}) {
  const hasRecommended = options.some((option) => option.isRecommended);
  const initialScope =
    scope === null || (scope === "RECOMMENDED" && !hasRecommended)
      ? "ALL"
      : scope;

  const [open, setOpen] = useState(false);
  const [chosenScope, setChosenScope] = useState<WatchScope>(initialScope);
  const [selected, setSelected] = useState(() => new Set(selectedKeys));
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [isPending, startTransition] = useTransition();

  function onOpenChange(next: boolean) {
    if (next) {
      setChosenScope(initialScope);
      setSelected(new Set(selectedKeys));
      setError(null);
      setCompleted(false);
    }
    setOpen(next);
  }

  function toggle(key: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const input = {
          slug,
          scope: chosenScope,
          entries:
            chosenScope === "CUSTOM"
              ? options
                  .filter(({ key }) => selected.has(key))
                  .map(({ mediaItemId, seasonNumbers }) => ({
                    mediaItemId,
                    seasonNumbers,
                  }))
              : [],
        };
        if (trigger === "edit") {
          const result = await editWatchPlan(input);
          if (result.error) setError(result.error);
          else setOpen(false);
          return;
        }
        const result = await saveWatchPlan(input);
        if (result.error) setError(result.error);
        else if (result.completed) setCompleted(true);
        else setOpen(false);
      } catch {
        setError("Could not save your plan. Try again.");
      }
    });
  }

  const customEmpty = chosenScope === "CUSTOM" && selected.size === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger === "start" ? (
        <DialogTrigger
          aria-pressed={pressed}
          className={cn(
            buttonVariants({
              variant: pressed ? "default" : "outline",
              size: "lg",
            }),
            "h-11 px-4",
          )}
        >
          {WATCH_STATUS_LABELS.WATCHING}
        </DialogTrigger>
      ) : (
        <DialogTrigger className="text-sm text-foreground underline underline-offset-4 transition-colors hover:text-primary">
          Edit plan
        </DialogTrigger>
      )}
      <DialogContent showCloseButton={!completed} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>What will you watch?</DialogTitle>
        </DialogHeader>
        {completed ? (
          <div className="flex flex-col gap-4">
            <p role="status">
              {"You've already watched everything in this plan"}
            </p>
            <DialogClose
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-11 px-4",
              )}
            >
              Close
            </DialogClose>
          </div>
        ) : (
          <>
            <RadioGroup
              aria-label="Which titles"
              value={chosenScope}
              onValueChange={(value) => {
                if (typeof value === "string" && isWatchScope(value))
                  setChosenScope(value);
              }}
            >
              <label className={rowClass}>
                <RadioGroupItem value="ALL" />
                All titles
              </label>
              {hasRecommended ? (
                <label className={rowClass}>
                  <RadioGroupItem value="RECOMMENDED" />
                  Recommended only
                </label>
              ) : null}
              <label className={rowClass}>
                <RadioGroupItem value="CUSTOM" />
                Choose titles
              </label>
            </RadioGroup>
            {chosenScope === "CUSTOM" ? (
              <div
                role="group"
                aria-label="Titles in watch order"
                className="max-h-80 overflow-y-auto border"
              >
                {options.map(({ key, title, seasonLabel }) => (
                  <label key={key} className={cn(rowClass, "px-3")}>
                    <Checkbox
                      checked={selected.has(key)}
                      onCheckedChange={(checked) => toggle(key, checked)}
                    />
                    {seasonLabel ? `${title} · ${seasonLabel}` : title}
                  </label>
                ))}
              </div>
            ) : null}
            {error ? (
              <p
                role="alert"
                className="border bg-background p-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            <button
              type="button"
              disabled={customEmpty || isPending}
              aria-busy={isPending}
              onClick={confirm}
              className={cn(
                buttonVariants({ variant: "default", size: "lg" }),
                "h-11 px-4",
              )}
            >
              {trigger === "edit" || pressed ? "Save plan" : "Start watching"}
            </button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
