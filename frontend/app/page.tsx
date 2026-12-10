import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, CalendarCheck2, Clock3, MapPin, ShieldCheck, Tag } from "lucide-react";
import CourtPhoto from "@/components/courts/CourtPhoto";
import HomeAccessNotice from "@/components/home/HomeAccessNotice";
import HeroQuickSearch from "@/components/home/HeroQuickSearch";
import { getFacilities } from "@/lib/catalog";
import { courtsHref } from "@/lib/court-search";

export const revalidate = 300;

const PREVIEW_SLOTS = [
  { time: "16:00", price: "80k", status: "available" as const },
  { time: "17:00", price: "120k", status: "booked" as const },
  { time: "18:00", price: "120k", status: "available" as const },
  { time: "19:00", price: "120k", status: "available" as const },
  { time: "20:00", price: "120k", status: "booked" as const },
  { time: "21:00", price: "80k", status: "available" as const },
];

export default async function HomePage() {
  const facilities = await getFacilities().catch(() => null);
  const featured = (facilities ?? []).filter(({ courtCount }) => courtCount > 0)
    .sort((left, right) => right.courtCount - left.courtCount).slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Suspense fallback={null}><HomeAccessNotice /></Suspense>

      {/* Hero Minimalism 2 Cột — Xanh lá tươi sáng chuyển nhạt dần sang Pastel */}
      <section className="boobad-hero-gradient relative overflow-hidden rounded-[2rem] border border-green-200/70 px-6 py-10 shadow-sm dark:border-green-900/60 sm:px-10 sm:py-14 lg:px-14">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Cột trái: Nội dung chính + Tìm kiếm nhanh */}
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-green-300/70 bg-white/80 px-3.5 py-1 text-xs font-semibold text-green-800 backdrop-blur dark:border-green-800 dark:bg-green-950/70 dark:text-green-300">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Đặt sân cầu lông trực tuyến · TP. Hồ Chí Minh
            </span>

            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              Tìm sân chuẩn thảm,{" "}
              <span className="bg-gradient-to-r from-green-600 to-emerald-500 bg-clip-text text-transparent dark:from-green-400 dark:to-emerald-300">
                giữ chỗ nhanh trong 30 giây
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Xem lịch trống theo từng khung giờ, so sánh giá giờ thường & cao điểm minh bạch và
              quản lý mọi lịch chơi của bạn trên một nền tảng tối giản.
            </p>

            <HeroQuickSearch />

            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-green-600 dark:text-green-400" />
                Chống trùng giờ tự động
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Tag className="h-4 w-4 text-green-600 dark:text-green-400" />
                Giảm 10% khi đặt từ 2 giờ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-4 w-4 text-green-600 dark:text-green-400" />
                Hủy linh hoạt trước 2 giờ
              </span>
            </div>
          </div>

          {/* Cột phải: Thẻ minh họa khung giờ trống tối giản */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-green-100 bg-white/95 p-5 shadow-lg shadow-green-900/5 backdrop-blur dark:border-green-900/70 dark:bg-[#0f1c15]/95 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-green-600 dark:text-green-400">
                    Minh họa khung giờ
                  </p>
                  <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    Thủ Đức Arena · Sân 01 Thảm PVC
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                    97 Man Thiện, TP. Thủ Đức
                  </p>
                </div>
                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 dark:bg-green-950 dark:text-green-300">
                  Mở 05:00 – 23:00
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {PREVIEW_SLOTS.map((slot) => (
                  <div
                    key={slot.time}
                    className={`rounded-xl border px-3 py-2.5 text-center transition ${
                      slot.status === "available"
                        ? "border-green-200 bg-green-50/70 text-green-900 dark:border-green-900 dark:bg-green-950/50 dark:text-green-200"
                        : "border-slate-100 bg-slate-50 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-500"
                    }`}
                  >
                    <p className="text-xs font-bold">{slot.time}</p>
                    <p className="mt-0.5 text-[11px] opacity-80">
                      {slot.status === "available" ? slot.price : "Đã đặt"}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-green-100 pt-4 dark:border-green-950">
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
                    Còn trống
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                    Đã kín
                  </span>
                </div>
                <Link
                  href="/courts"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:text-green-800 dark:text-green-400 dark:hover:text-green-300"
                >
                  Đặt ngay
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="featured-facilities" className="mt-14">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 id="featured-facilities" className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Cụm sân nổi bật</h2>
          <Link href="/courts" className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-700 hover:underline dark:text-green-400">
            Xem tất cả sân <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {featured.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((facility) => (
              <Link
                key={facility._id}
                href={courtsHref(new URLSearchParams({ facilityId: facility._id }))}
                className="group overflow-hidden rounded-2xl border border-green-100 bg-white shadow-xs transition hover:border-green-300 dark:border-green-950 dark:bg-[#0f1c15]"
              >
                <div className="relative aspect-[1.8] bg-green-50 dark:bg-green-950">
                  <CourtPhoto src={facility.coverImage} alt="" sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" />
                </div>
                <div className="p-5">
                  <h3 className="font-bold text-slate-900 group-hover:text-green-700 dark:text-white dark:group-hover:text-green-300">{facility.name}</h3>
                  <p className="mt-2 flex items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4 shrink-0 text-green-600 dark:text-green-400" aria-hidden="true" />
                      {facility.district}
                    </span>
                    <span className="shrink-0 font-semibold text-green-700 dark:text-green-300">{facility.courtCount} sân</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-green-100 bg-white p-5 text-sm text-slate-600 dark:border-green-950 dark:bg-[#0f1c15] dark:text-slate-300">
            {facilities ? "Chưa có cụm sân nào hiển thị." : "Tạm thời chưa thể tải các cụm sân."}
          </p>
        )}
      </section>

      <section aria-labelledby="booking-steps" className="mt-14">
        <h2 id="booking-steps" className="mb-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Cách đặt sân</h2>
        <ol className="grid gap-6 md:grid-cols-3">
        <li className="rounded-2xl border border-green-100 bg-white p-6 shadow-xs transition hover:border-green-200 dark:border-green-950 dark:bg-[#0f1c15]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-950/80 dark:text-green-400">
            <MapPin className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">Tìm sân</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Lọc theo khu vực, mặt sân và mức giá phù hợp.
          </p>
        </li>

        <li className="rounded-2xl border border-green-100 bg-white p-6 shadow-xs transition hover:border-green-200 dark:border-green-950 dark:bg-[#0f1c15]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-950/80 dark:text-green-400">
            <Clock3 className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">Chọn khung giờ</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Mở chi tiết sân để xem lịch trống và giá theo giờ.
          </p>
        </li>

        <li className="rounded-2xl border border-green-100 bg-white p-6 shadow-xs transition hover:border-green-200 dark:border-green-950 dark:bg-[#0f1c15]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-950/80 dark:text-green-400">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">Xác nhận lịch</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Kiểm tra báo giá, xác nhận đặt sân và xem mã đơn trong Lịch của tôi.
          </p>
        </li>
        </ol>
      </section>
    </div>
  );
}
