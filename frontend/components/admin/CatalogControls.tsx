"use client";

import { useMutation } from "@tanstack/react-query";
import { AlertCircle, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import toast from "react-hot-toast";
import { describeCatalogError } from "@/lib/admin-catalog";

export const primaryButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton = "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";
export const catalogInput = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-emerald-700 placeholder:text-slate-500 aria-invalid:border-rose-600 disabled:opacity-60";

export function catalogSuccess(message: string) {
  toast.success(message, { position: "bottom-center", style: { pointerEvents: "none" } });
}

export function CatalogError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { message, conflict } = describeCatalogError(error);
  return (
    <div role="alert" className={
      "flex flex-wrap items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm " +
      (conflict ? "border-amber-300 bg-amber-50 text-amber-950" : "border-rose-200 bg-rose-50 text-rose-900")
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
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-950 shadow-2xl backdrop:bg-slate-950/55"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
        <h2 id={headingId} className="text-lg font-bold tracking-tight">{title}</h2>
        <button type="button" aria-label="Đóng hộp thoại" disabled={busy} onClick={onClose} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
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
      <label htmlFor={id} className="block text-sm font-semibold text-slate-800">{label}</label>
      {children}
      {error ? <p id={id + "-help"} className="text-xs text-rose-700">{error}</p> : (
        hint && <p id={id + "-help"} className="text-xs text-slate-600">{hint}</p>
      )}
    </div>
  );
}

export function CatalogVisibility({ visible, maintenance }: { visible: boolean; maintenance?: boolean }) {
  const color = !visible ? "bg-slate-100 text-slate-700" : maintenance ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900";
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
      <p className="text-sm leading-relaxed text-slate-700">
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
