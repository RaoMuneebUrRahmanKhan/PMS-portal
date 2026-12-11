"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/shared/error-state";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[DashboardError]", error);
  }, [error]);

  return (
    <div className="py-10">
      <ErrorState
        title="Unable to load clinic workspace"
        message={
          error.message ||
          "An unexpected error occurred while loading this page. Your session and data remain safe."
        }
        onRetry={reset}
      />
    </div>
  );
}
