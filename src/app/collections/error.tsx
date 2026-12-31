"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { NoticePage } from "@/components/notice-page";
import { Button } from "@/components/ui/button";

export default function CollectionsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <NoticePage
      icon={
        <div className="flex size-12 items-center justify-center bg-destructive/15 text-destructive">
          <AlertTriangle />
        </div>
      }
      title="Collections are temporarily unavailable"
      description="The collections database is not ready yet. Apply the pending Prisma migration, then retry this page."
    >
      <Button type="button" onClick={reset}>
        <RefreshCw /> Retry
      </Button>
    </NoticePage>
  );
}
