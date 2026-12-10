"use client";

import { Heart } from "lucide-react";
import toast from "react-hot-toast";
import { useFavoriteStore } from "@/store/useFavoriteStore";
import type { FavoriteCourt } from "@/types";

interface FavoriteButtonProps {
  court: FavoriteCourt;
  showLabel?: boolean;
  className?: string;
}

/**
 * Component tái sử dụng cho TV2 (gắn vào Card sân ở /courts và trang chi tiết /courts/[slug]).
 */
export default function FavoriteButton({
  court,
  showLabel = false,
  className = "",
}: FavoriteButtonProps) {
  const isFav = useFavoriteStore((s) => s.favorites.some((item) => item._id === court._id));
  const toggleFavorite = useFavoriteStore((s) => s.toggleFavorite);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleFavorite(court);
    if (added) {
      toast.success(`Đã lưu "${court.name}" vào yêu thích`);
    } else {
      toast("Đã bỏ khỏi danh sách yêu thích");
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isFav ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition ${
        isFav
          ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-400"
          : "border-green-100 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-600 dark:border-green-900/70 dark:bg-[#0f1c15] dark:text-slate-300 dark:hover:text-rose-400"
      } ${className}`}
    >
      <Heart className={`h-4 w-4 ${isFav ? "fill-current" : ""}`} />
      {showLabel && <span>{isFav ? "Đã thích" : "Yêu thích"}</span>}
    </button>
  );
}
