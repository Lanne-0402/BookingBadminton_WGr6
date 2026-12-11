"use client";

import { useMutation } from "@tanstack/react-query";
import { AlertCircle, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import toast from "react-hot-toast";
import { catalogValidationIssues, describeCatalogError } from "@/lib/admin-catalog";

export const primaryButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition hover:border-emerald-300 hover:text-green-900 dark:hover:text-green-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";
export const catalogInput = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-emerald-700 placeholder:text-muted-foreground aria-invalid:border-rose-600 disabled:opacity-60";

export function catalogSuccess(message: string) {
  toast.success(message, { position: "bottom-center", style: { pointerEvents: "none" } });
}

export function useCatalogFormErrors<Values extends FieldValues>(
  error: unknown,
  fields: readonly FieldPath<Values>[],
  setError: UseFormSetError<Values>,
) {
  useEffect(() => {
    const issues = catalogValidationIssues(error);
    let focusNext = true;
    for (const field of fields) {
      const issue = issues.find((entry) => entry.field === field && entry.message);
      if (issue) {
        setError(field, { type: "server", message: issue.message }, { shouldFocus: focusNext });
        focusNext = false;
      }
    }
  }, [error, fields, setError]);

  const issues = catalogValidationIssues(error);
  return Boolean(error) && (
    issues.length === 0 || issues.some(({ field, message }) => !message || !fields.some((name) => name === field))
  );
}

export function CatalogError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { message, conflict } = describeCatalogError(error);
  return (
    <div role="alert" className={
      "flex flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm " +
      (conflict ? "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200" : "border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/55 text-rose-900 dark:text-rose-200")
    }>
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="cursor-pointer font-bold underline underline-offset-4">Thử lại</button>}
    </div>
  );
}

export function CatalogDialog({ title, onClose, busy, children }: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-slate-950/55"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <h2 id={headingId} className="text-lg font-bold tracking-tight">{title}</h2>
        <button type="button" aria-label="Đóng hộp thoại" disabled={busy} onClick={onClose} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-muted/75 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="px-4 py-5 sm:px-6">{children}</div>
    </dialog>
  );
}

export function CatalogField({ id, label, error, hint, className, children }: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={"min-w-0 space-y-1.5 " + (className ?? "")}>
      <label htmlFor={id} className="block text-sm font-semibold text-foreground">{label}</label>
      {children}
      {error ? <p id={id + "-help"} className="text-xs text-rose-700 dark:text-rose-300">{error}</p> : (
        hint && <p id={id + "-help"} className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

export function CatalogVisibility({ visible, maintenance }: { visible: boolean; maintenance?: boolean }) {
  const color = !visible ? "bg-muted text-foreground" : maintenance ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200" : "bg-green-100 dark:bg-green-950/70 text-green-900 dark:text-green-200";
  return (
    <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap " + color}>
      {!visible ? "Đã ẩn" : maintenance ? "Bảo trì" : "Đang hiển thị"}
    </span>
  );
}

export function DeleteCatalogDialog({ kind, name, remove, refresh, onClose }: {
  kind: "cơ sở" | "sân";
  name: string;
  remove: () => Promise<void>;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const deletion = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      await refresh();
      catalogSuccess("Đã ẩn " + kind);
      onClose();
    },
  });

  return (
    <CatalogDialog title={"Xóa " + kind + "?"} onClose={onClose} busy={deletion.isPending}>
      <p className="text-sm leading-relaxed text-foreground">
        “{name}” sẽ được ẩn khỏi danh sách công khai. Lịch sử đặt sân vẫn được giữ.
      </p>
      {deletion.error && <div className="mt-4"><CatalogError error={deletion.error} /></div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} disabled={deletion.isPending} className={secondaryButton}>Hủy</button>
        <button
          type="button"
          onClick={() => deletion.mutate()}
          disabled={deletion.isPending}
          className="min-h-10 cursor-pointer rounded-lg bg-rose-700 px-4 py-2 text-sm font-bold text-white hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {deletion.isPending ? "Đang xóa…" : "Xóa " + kind}
        </button>
      </div>
    </CatalogDialog>
  );
}
