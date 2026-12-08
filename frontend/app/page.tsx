import Link from "next/link";
import { CalendarDays, MapPin, ShieldCheck, Sparkles } from "lucide-react";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {error === "forbidden" && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          Bạn không có quyền truy cập khu vực Quản trị (ADMIN). Vui lòng đăng nhập bằng tài khoản Quản trị viên.
        </div>
      )}

      <section className="rounded-3xl bg-gradient-to-br from-emerald-700 to-teal-900 px-6 py-14 text-white shadow-lg sm:px-12">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5" />
          Đồ án Lập trình Web · Nhóm 6
        </span>
        <h1 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-5xl">
          Đặt lịch sân cầu lông nhanh chóng, xem giờ trống theo thời gian thực
        </h1>
        <p className="mt-4 max-w-xl text-base text-emerald-100">
          Tìm cụm sân gần bạn, so sánh giá giờ thường & giờ cao điểm, đặt sân giữ chỗ tức thì
          và quản lý lịch chơi dễ dàng.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/courts"
            className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-emerald-800 shadow hover:bg-emerald-50 transition"
          >
            Khám phá sân ngay
          </Link>
          <Link
            href="/my-bookings"
            className="rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 transition"
          >
            Xem lịch đã đặt
          </Link>
        </div>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <ShieldCheck className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 text-lg font-bold">Thành viên 1 — Auth & Layout</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            JWT Email/Password, Đăng nhập/Đăng ký, Hồ sơ, Sân yêu thích, Dark/Light Mode và bảo vệ route 2 lớp.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <MapPin className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 text-lg font-bold">Thành viên 2 — Cơ sở, Sân & SEO</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Trang chủ, Danh sách sân (lọc/phân trang), Chi tiết sân chuẩn SEO và Quản lý sân Admin.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CalendarDays className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 text-lg font-bold">Thành viên 3 — Đặt lịch & Thống kê</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Lưới khung giờ trống, báo giá tự động, chống trùng giờ, Lịch của tôi và Dashboard Thống kê.
          </p>
        </div>
      </section>
    </div>
  );
}
