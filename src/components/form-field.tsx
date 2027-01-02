import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A labelled text input. `id` must be unique on the page, or the label focuses the wrong input. */
export function FormField({
  id,
  label,
  ...inputProps
}: ComponentProps<typeof Input> & { id: string; label: string }) {
  return (
    <label className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...inputProps} />
    </label>
  );
}

export function FormError({ error }: { error: string }) {
  return error ? (
    <p className="text-sm text-destructive" role="alert">
      {error}
    </p>
  ) : null;
}
