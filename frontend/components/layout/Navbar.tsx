"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  CalendarCheck,
  Heart,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";
import BrandLogo from "@/components/layout/BrandLogo";
import { authService } from "@/lib/authService";
import { useHydrated } from "@/lib/useHydrated";
import { useAuthStore } from "@/store/useAuthStore";
import { useFavoriteStore } from "@/store/useFavoriteStore";
import { useThemeStore } from "@/store/useThemeStore";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mounted = useHydrated();

  const { user, clearAuth } = useAuthStore();
  const favoriteCount = useFavoriteStore((s) => s.favorites.length);
  const { theme, toggleTheme } = useThemeStore();

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Vẫn xóa phiên phía client ngay cả khi accessToken đã hết hạn
    } finally {
      clearAuth();
      queryClient.clear();
      setMobileOpen(false);
      toast.success("Đã đăng xuất thành công");
      router.push("/login");
    }
  };

  const navLinkClass = (href: string) => {
    const active = pathname === href || (href !== "/" && pathname.startsWith(href));
    return `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
      active
        ? "bg-green-50 font-semibold text-green-700 dark:bg-green-950/70 dark:text-green-300"
        : "text-slate-600 hover:bg-green-50/60 hover:text-green-700 dark:text-slate-300 dark:hover:bg-green-950/40 dark:hover:text-green-300"
    }`;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-green-100/90 bg-white/90 backdrop-blur-md dark:border-green-950/80 dark:bg-[#0b1610]/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <BrandLogo />

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1.5 text-sm font-medium md:flex">
          <Link href="/courts" className={navLinkClass("/courts")}>
            Danh sách sân
          </Link>
          <Link href="/my-bookings" className={navLinkClass("/my-bookings")}>
            <CalendarCheck className="h-4 w-4" />
            Lịch của tôi
          </Link>
          <Link href="/favorites" className={navLinkClass("/favorites")}>
            <Heart className="h-4 w-4" />
            Yêu thích
            {mounted && favoriteCount > 0 && (
              <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-700 dark:bg-green-900/70 dark:text-green-300">
                {favoriteCount}
              </span>
            )}
          </Link>
          {mounted && user?.role === "ADMIN" && (
            <Link href="/admin/stats" className={navLinkClass("/admin")}>
              <ShieldCheck className="h-4 w-4" />
              Quản trị
            </Link>
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Chuyển đổi chế độ sáng/tối"
            className="rounded-full border border-green-100 bg-green-50/50 p-2 text-slate-600 hover:border-green-200 hover:bg-green-50 dark:border-green-900/70 dark:bg-green-950/40 dark:text-slate-300 dark:hover:bg-green-950 transition"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {mounted && user ? (
            <>
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-full border border-green-100 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:border-green-300 hover:text-green-700 dark:border-green-900/70 dark:bg-[#0f1c15] dark:text-slate-200 dark:hover:border-green-700 dark:hover:text-green-300 transition"
              >
                <UserIcon className="h-4 w-4 text-green-600 dark:text-green-400" />
                <span className="max-w-[140px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-sm font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full px-4 py-1.5 text-sm font-medium text-slate-700 hover:text-green-700 dark:text-slate-300 dark:hover:text-green-400 transition"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="boobad-cta-gradient rounded-full px-4.5 py-1.5 text-sm font-semibold text-white shadow-sm shadow-green-500/20 transition"
              >
                Đăng ký
              </Link>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Chuyển đổi chế độ sáng/tối"
            className="rounded-full border border-green-100 p-2 text-slate-600 dark:border-green-900/70 dark:text-slate-300"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-full p-2 text-slate-600 hover:bg-green-50 dark:text-slate-300 dark:hover:bg-green-950/60"
            aria-label="Mở menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-green-100 bg-white px-4 py-4 dark:border-green-950 dark:bg-[#0b1610] md:hidden">
          <div className="flex flex-col gap-2 text-sm font-medium">
            <Link href="/courts" onClick={() => setMobileOpen(false)} className={navLinkClass("/courts")}>
              Danh sách sân
            </Link>
            <Link
              href="/my-bookings"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass("/my-bookings")}
            >
              <CalendarCheck className="h-4 w-4" />
              Lịch của tôi
            </Link>
            <Link
              href="/favorites"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass("/favorites")}
            >
              <Heart className="h-4 w-4" />
              Yêu thích ({mounted ? favoriteCount : 0})
            </Link>
            {mounted && user?.role === "ADMIN" && (
              <Link
                href="/admin/stats"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass("/admin")}
              >
                <ShieldCheck className="h-4 w-4" />
                Quản trị
              </Link>
            )}

            <div className="mt-2 flex gap-2 border-t border-green-100 pt-3 dark:border-green-950">
              {mounted && user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-full border border-green-200 py-2 text-center dark:border-green-900"
                  >
                    {user.name}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex-1 rounded-full bg-rose-600 py-2 text-center text-white"
                  >
                    Đăng xuất
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-full border border-slate-200 py-2 text-center dark:border-slate-700"
                  >
                    Đăng nhập
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="boobad-cta-gradient flex-1 rounded-full py-2 text-center font-semibold text-white"
                  >
                    Đăng ký
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
