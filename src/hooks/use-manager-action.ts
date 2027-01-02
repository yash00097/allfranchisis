"use client";

import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export type ManagerAction = (formData: FormData) => Promise<{ error?: string }>;

// Runs a manager Server Action, keeps its error message, and refreshes on success.
export function useManagerAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function run(
    action: ManagerAction,
    formData: FormData,
    onSuccess?: () => void,
    fallback = "Something went wrong. Please try again.",
  ) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action(formData);
        if (result.error) {
          setError(result.error);
          return;
        }
        onSuccess?.();
        router.refresh();
      } catch (cause) {
        Sentry.captureException(cause);
        setError(fallback);
      }
    });
  }

  return { pending, error, run };
}
