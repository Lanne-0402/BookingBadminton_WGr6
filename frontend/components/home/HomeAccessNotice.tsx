"use client";

import { useSearchParams } from "next/navigation";

export default function HomeAccessNotice() {
  if (useSearchParams().get("error") !== "forbidden") return null;

  return (
    <p role="alert" className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
      Bạn không có quyền truy cập khu vực Quản trị. Vui lòng đăng nhập bằng tài khoản Quản trị viên.
    </p>
  );
}
