"use client";

import { RouteErrorView } from "@/components/booking/RouteErrorView";

export default function AdminBookingsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      title="Không thể tải danh sách quản lý đơn"
      message={error.message}
      onRetry={reset}
    />
  );
}
