import Link from "next/link";
import type { ReactNode } from "react";

// TODO (TV1): Bổ sung kiểm tra quyền ADMIN (redirect nếu chưa login hoặc không phải ADMIN)
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row lg:px-8">
      <aside className="w-full shrink-0 md:w-60">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Quản trị viên
          </p>
          <nav className="mt-3 flex flex-col gap-1 text-sm font-medium text-slate-700">
            <Link href="/admin/stats" className="rounded-lg px-3 py-2 hover:bg-emerald-50 hover:text-emerald-700">
              Thống kê (TV3)
            </Link>
            <Link href="/admin/bookings" className="rounded-lg px-3 py-2 hover:bg-emerald-50 hover:text-emerald-700">
              Quản lý đơn đặt (TV3)
            </Link>
            <Link href="/admin/facilities" className="rounded-lg px-3 py-2 hover:bg-emerald-50 hover:text-emerald-700">
              Quản lý cơ sở (TV2)
            </Link>
            <Link href="/admin/courts" className="rounded-lg px-3 py-2 hover:bg-emerald-50 hover:text-emerald-700">
              Quản lý sân (TV2)
            </Link>
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {children}
      </div>
    </div>
  );
}
