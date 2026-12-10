"use client";

import { RouteErrorView } from "@/components/booking/RouteErrorView";

export default function AdminStatsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      title="Không thể tải bảng thống kê"
      message={error.message}
      onRetry={reset}
    />
  );
}
