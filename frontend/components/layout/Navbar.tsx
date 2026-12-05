"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X, Heart, CalendarCheck, ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";
import { useFavoriteStore } from "@/store/useFavoriteStore";

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, clearAuth } = useAuthStore();
  const favoriteCount = useFavoriteStore((s) => s.favoriteIds.length);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-emerald-700">
          <span>ShuttleBook</span>
          <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
            Gr6
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
          <Link href="/courts" className="hover:text-emerald-600 transition">
            Danh sách sân
          </Link>
          <Link href="/my-bookings" className="flex items-center gap-1 hover:text-emerald-600 transition">
            <CalendarCheck className="h-4 w-4" />
            Lịch của tôi
          </Link>
          <Link href="/favorites" className="flex items-center gap-1 hover:text-emerald-600 transition">
            <Heart className="h-4 w-4" />
            Yêu thích
            {favoriteCount > 0 && (
              <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-600">
                {favoriteCount}
              </span>
            )}
          </Link>
          {user?.role === "ADMIN" && (
            <Link href="/admin/stats" className="flex items-center gap-1 text-indigo-600 hover:text-indigo-700">
              <ShieldCheck className="h-4 w-4" />
              Quản trị
            </Link>
          )}
        </nav>

        {/* Auth Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link href="/profile" className="text-sm font-medium text-slate-700 hover:text-emerald-600">
                {user.name}
              </Link>
              <button
                type="button"
                onClick={clearAuth}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-emerald-600"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 transition"
              >
                Đăng ký
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Mở menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link href="/courts" onClick={() => setMobileOpen(false)}>
              Danh sách sân
            </Link>
            <Link href="/my-bookings" onClick={() => setMobileOpen(false)}>
              Lịch của tôi
            </Link>
            <Link href="/favorites" onClick={() => setMobileOpen(false)}>
              Yêu thích ({favoriteCount})
            </Link>
            <Link href="/admin/stats" onClick={() => setMobileOpen(false)}>
              Quản trị
            </Link>
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-lg border border-slate-300 py-2 text-center"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-lg bg-emerald-600 py-2 text-center text-white"
              >
                Đăng ký
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
