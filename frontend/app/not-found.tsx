import Link from "next/link";
import { Compass, Home, Search } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-600 dark:bg-green-950/60 dark:text-green-400">
        <Compass className="h-7 w-7" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-green-600 dark:text-green-400">
        Lỗi 404
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        Không tìm thấy trang yêu cầu
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="boobad-cta-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
        >
          <Home className="h-4 w-4" />
          Về trang chủ
        </Link>
        <Link
          href="/courts"
          className="inline-flex items-center gap-2 rounded-xl border border-green-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-green-50 dark:border-green-900 dark:bg-[#0f1c15] dark:text-slate-200 dark:hover:bg-green-950/50"
        >
          <Search className="h-4 w-4" />
          Tìm sân cầu lông
        </Link>
      </div>
    </div>
  );
}
