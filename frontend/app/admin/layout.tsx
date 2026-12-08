"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import toast from "react-hot-toast";
import { BarChart3, Building2, CalendarClock, LayoutGrid, ShieldAlert } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";

const adminNavItems = [
  { href: "/admin/stats", label: "Thống kê (TV3)", icon: BarChart3 },
  { href: "/admin/bookings", label: "Quản lý đơn đặt (TV3)", icon: CalendarClock },
  { href: "/admin/facilities", label: "Quản lý cơ sở (TV2)", icon: Building2 },
  { href: "/admin/courts", label: "Quản lý sân (TV2)", icon: LayoutGrid },
];

/**
 * Lớp bảo vệ thứ 2 phía Client cho khu vực /admin/* (sau proxy.ts ở Server).
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, hasHydrated } = useAuthStore();

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) {
      router.replace(`/login?from=${encodeURIComponent(pathname)}`);
      return;
    }
    if (user.role !== "ADMIN") {
      toast.error("Bạn không có quyền truy cập khu vực quản trị");
      router.replace("/");
    }
  }, [hasHydrated, user, pathname, router]);

  if (!hasHydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
        Đang kiểm tra quyền truy cập...
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
        <ShieldAlert className="h-12 w-12 text-rose-500" />
        <h2 className="mt-3 text-lg font-bold">Không có quyền truy cập</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Khu vực này chỉ dành cho tài khoản Quản trị viên (ADMIN).
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row lg:px-8">
      <aside className="w-full shrink-0 md:w-64">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Quản trị viên
          </p>
          <nav className="mt-3 flex flex-col gap-1 text-sm font-medium">
            {adminNavItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition ${
                    active
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {children}
      </div>
    </div>
  );
}
