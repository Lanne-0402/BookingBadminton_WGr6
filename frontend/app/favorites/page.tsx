"use client";

import Link from "next/link";
import toast from "react-hot-toast";
import { Heart, MapPin, Trash2 } from "lucide-react";
import { useHydrated } from "@/lib/useHydrated";
import { useFavoriteStore } from "@/store/useFavoriteStore";
import type { FavoriteCourt, SurfaceType } from "@/types";

const SURFACE_LABELS: Record<SurfaceType, string> = {
  THAM_PVC: "Thảm PVC",
  SAN_GO: "Sân gỗ",
  TIEU_CHUAN: "Tiêu chuẩn",
};

const SAMPLE_COURTS: FavoriteCourt[] = [
  {
    _id: "sample-thu-duc-01",
    slug: "thu-duc-san-01-tham-pvc",
    name: "Sân 01 - Thảm PVC Chuẩn",
    facilityName: "Cụm Sân Cầu Lông Thủ Đức Arena",
    district: "TP. Thủ Đức",
    surfaceType: "THAM_PVC",
    pricePerHour: 80000,
    peakPricePerHour: 120000,
    image: "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800",
  },
  {
    _id: "sample-binh-thanh-a1",
    slug: "binh-thanh-san-a1",
    name: "Sân A1 - Thảm Yonex",
    facilityName: "CLB Cầu Lông Bình Thạnh Pro",
    district: "Quận Bình Thạnh",
    surfaceType: "THAM_PVC",
    pricePerHour: 90000,
    peakPricePerHour: 130000,
    image: "https://images.unsplash.com/photo-1613918431703-aa50889e3be8?w=800",
  },
];

export default function FavoritesPage() {
  const mounted = useHydrated();
  const { favorites, removeFavorite, toggleFavorite, clearFavorites } = useFavoriteStore();

  if (!mounted) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
        Đang tải danh sách sân yêu thích...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sân cầu lông yêu thích</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Bạn đang lưu {favorites.length} sân để đặt lịch nhanh
          </p>
        </div>
        {favorites.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clearFavorites();
              toast("Đã xóa toàn bộ danh sách yêu thích");
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-1.5 text-sm font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition"
          >
            <Trash2 className="h-4 w-4" />
            Xóa tất cả
          </button>
        )}
      </div>

      {favorites.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-3xl border border-dashed border-green-200 bg-gradient-to-b from-green-50/40 to-white px-6 py-16 text-center dark:border-green-900/70 dark:from-green-950/20 dark:to-[#0f1c15]">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-green-600 dark:bg-green-950/70 dark:text-green-400">
            <Heart className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold">Chưa có sân yêu thích nào</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Nhấn biểu tượng trái tim trên các sân cầu lông bạn hay chơi để lưu lại và đặt nhanh lần sau.
          </p>
          <Link
            href="/courts"
            className="boobad-cta-gradient mt-6 rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-green-500/20 transition"
          >
            Khám phá danh sách sân
          </Link>
          <button
            type="button"
            onClick={() => {
              SAMPLE_COURTS.forEach((c) => toggleFavorite(c));
              toast.success("Đã thêm 2 sân mẫu vào yêu thích");
            }}
            className="mt-3 text-xs font-medium text-slate-400 underline-offset-4 hover:text-green-600 hover:underline dark:hover:text-green-400 transition"
          >
            Xem thử với 2 sân mẫu
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {favorites.map((court) => (
            <article
              key={court._id}
              className="flex flex-col overflow-hidden rounded-2xl border border-green-100 bg-white shadow-xs transition hover:border-green-200 hover:shadow-md dark:border-green-950 dark:bg-[#0f1c15]"
            >
              <div className="relative h-44 w-full bg-green-50 dark:bg-green-950/40">
                {court.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={court.image}
                    alt={court.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    BooBad Court
                  </div>
                )}
                <span className="absolute left-3 top-3 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                  {SURFACE_LABELS[court.surfaceType] || court.surfaceType}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeFavorite(court._id);
                    toast(`Đã bỏ "${court.name}" khỏi yêu thích`);
                  }}
                  aria-label="Bỏ yêu thích"
                  className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-rose-600 shadow hover:bg-white dark:bg-slate-900/90"
                >
                  <Heart className="h-4 w-4 fill-current" />
                </button>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-green-600 dark:text-green-400">
                  {court.facilityName}
                </p>
                <h2 className="mt-1 text-lg font-bold">{court.name}</h2>
                <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                  {court.district}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-green-50/60 p-3 text-xs dark:bg-[#08110c]">
                  <div>
                    <p className="text-slate-500">Giờ thường</p>
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      {court.pricePerHour.toLocaleString("vi-VN")}đ/h
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Cao điểm (17h–21h)</p>
                    <p className="font-bold text-amber-600 dark:text-amber-400">
                      {court.peakPricePerHour.toLocaleString("vi-VN")}đ/h
                    </p>
                  </div>
                </div>

                <Link
                  href={`/courts/${court.slug}`}
                  className="boobad-cta-gradient mt-4 block w-full rounded-xl py-2.5 text-center text-sm font-semibold text-white shadow-sm shadow-green-500/20 transition"
                >
                  Xem lịch trống & Đặt sân
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
