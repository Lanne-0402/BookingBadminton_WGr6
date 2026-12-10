"use client";

import { RouteErrorView } from "@/components/booking/RouteErrorView";

export default function MyBookingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      title="Không thể tải lịch đặt sân"
      message={error.message}
      onRetry={reset}
    />
  );
}
