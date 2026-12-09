"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RouteErrorView({
  title,
  message,
  onRetry,
}: {
  title: string;
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[45vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
        <AlertCircle className="size-5" />
      </div>
      <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {message || "Không thể tải dữ liệu cho trang này. Vui lòng thử lại."}
      </p>
      <Button variant="outline" size="sm" className="mt-4 gap-1.5" onClick={onRetry}>
        <RefreshCw className="size-3.5" />
        Thử lại
      </Button>
    </div>
  );
}
