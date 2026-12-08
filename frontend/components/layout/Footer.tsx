import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 lg:px-8">
        <div>
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            ShuttleBook — Nền tảng Đặt lịch Sân Cầu Lông (Nhóm 6)
          </p>
          <p className="text-xs">Đồ án cuối kỳ Lập trình Web · Next.js 16 + Express 5 + MongoDB Atlas</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <Link href="/courts" className="hover:text-emerald-600 dark:hover:text-emerald-400">
            Tìm sân
          </Link>
          <Link href="/my-bookings" className="hover:text-emerald-600 dark:hover:text-emerald-400">
            Lịch đặt
          </Link>
          <Link href="/favorites" className="hover:text-emerald-600 dark:hover:text-emerald-400">
            Yêu thích
          </Link>
        </div>
      </div>
    </footer>
  );
}
