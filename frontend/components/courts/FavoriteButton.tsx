"use client";

import { Heart } from "lucide-react";
import { useFavoriteStore } from "@/store/useFavoriteStore";

export default function FavoriteButton({ courtId, compact = false }: { courtId: string; compact?: boolean }) {
  const favorite = useFavoriteStore((state) => state.favoriteIds.includes(courtId));
  const toggleFavorite = useFavoriteStore((state) => state.toggleFavorite);
  const label = favorite ? "Bỏ yêu thích" : "Thêm vào yêu thích";

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={favorite}
      onClick={() => toggleFavorite(courtId)}
      className={
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm transition hover:border-rose-200 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 " +
        (compact ? "size-10" : "min-h-11 px-4")
      }
    >
      <Heart className={"size-[18px]" + (favorite ? " fill-rose-500 text-rose-500" : "")} aria-hidden="true" />
      {!compact && (favorite ? "Đã yêu thích" : "Yêu thích")}
    </button>
  );
}
