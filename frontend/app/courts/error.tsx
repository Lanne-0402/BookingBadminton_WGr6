"use client";

import { AlertCircle } from "lucide-react";

export default function CourtsError({ retry }: { retry: () => void }) {
  return (
    <section className="mx-auto grid max-w-2xl justify-items-center px-6 py-20 text-center" role="alert">
      <AlertCircle className="mb-4 size-8 text-green-800 dark:text-green-300" aria-hidden="true" />
      <h2 className="text-2xl font-extrabold tracking-tight">Tạm thời chưa thể tải dữ liệu sân</h2>
      <p className="mt-3 text-muted-foreground">Bạn có thể thử tải lại trang này.</p>
      <button type="button" onClick={retry} className="mt-6 cursor-pointer rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-900">
        Thử lại
      </button>
    </section>
  );
}
