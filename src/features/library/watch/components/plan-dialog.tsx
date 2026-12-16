"use client";

import { cn } from "cn";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { editPlan, startWatching } from "@/features/library/watch/actions";
import {
  ActionError,
  useWatchAction,
} from "@/features/library/watch/components/watch-provider";
import {
  isWatchScope,
  type PlanOption,
  type WatchScope,
} from "@/features/library/watch/rules";

type PlanFormProps = {
  slug: string;
  mode: "start" | "edit";
  options: PlanOption[];
  scope: WatchScope | null;
  selectedKeys: string[];
};

const rowClass = "flex min-h-11 cursor-pointer items-center gap-3";

export function PlanDialog({
  open,
  onOpenChange,
  ...form
}: PlanFormProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>What will you watch?</DialogTitle>
        </DialogHeader>
        {/* DialogContent unmounts when closed, so the form starts fresh. */}
        <PlanForm {...form} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PlanForm({
  slug,
  mode,
  options,
  scope,
  selectedKeys,
  onSaved,
}: PlanFormProps & { onSaved: () => void }) {
  const hasRecommended = options.some((option) => option.isRecommended);
  const [chosenScope, setChosenScope] = useState<WatchScope>(
    scope === null || (scope === "RECOMMENDED" && !hasRecommended)
      ? "ALL"
      : scope,
  );
  const [selected, setSelected] = useState(() => new Set(selectedKeys));
  const [completed, setCompleted] = useState(false);
  const { isPending, error, run } = useWatchAction();

  function toggle(key: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const confirm = () =>
    run(async () => {
      const input = {
        slug,
        scope: chosenScope,
        entries:
          chosenScope === "CUSTOM"
            ? options
                .filter(({ key }) => selected.has(key))
                .map(({ ref }) => ref)
            : [],
      };
      if (mode === "edit") {
        const { error } = await editPlan(input);
        if (!error) onSaved();
        return error;
      }
      const result = await startWatching(input);
      if (result.completed) setCompleted(true);
      else if (!result.error) onSaved();
      return result.error;
    }, "Could not save your plan. Try again.");

  if (completed)
    return (
      <div className="flex flex-col gap-4">
        <p role="status">{"You've already watched everything in this plan"}</p>
        <DialogClose
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "h-11 px-4",
          )}
        >
          Close
        </DialogClose>
      </div>
    );

  return (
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
          {options.map(({ key, label }) => (
            <label key={key} className={cn(rowClass, "px-3")}>
              <Checkbox
                checked={selected.has(key)}
                onCheckedChange={(checked) => toggle(key, checked)}
              />
              {label}
            </label>
          ))}
        </div>
      ) : null}
      <ActionError message={error} />
      <button
        type="button"
        disabled={
          (chosenScope === "CUSTOM" && selected.size === 0) || isPending
        }
        aria-busy={isPending}
        onClick={confirm}
        className={cn(
          buttonVariants({ variant: "default", size: "lg" }),
          "h-11 px-4",
        )}
      >
        {mode === "edit" ? "Save plan" : "Start watching"}
      </button>
    </>
  );
}
