"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MapPin, Search } from "lucide-react";

const DISTRICTS = [
  "Tất cả khu vực",
  "TP. Thủ Đức",
  "Quận Bình Thạnh",
  "Quận 7",
];

/**
 * Thanh tìm sân nhanh trên Hero — điều hướng tới /courts?district=...&q=...
 * khớp 100% query params lọc sân của hệ thống.
 */
export default function HeroQuickSearch() {
  const router = useRouter();
  const [district, setDistrict] = useState("Tất cả khu vực");
  const [keyword, setKeyword] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (district && district !== "Tất cả khu vực") {
      params.set("district", district);
    }
    if (keyword.trim()) {
      params.set("q", keyword.trim());
    }
    const query = params.toString();
    router.push(query ? `/courts?${query}` : "/courts");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-7 flex flex-col gap-2 rounded-2xl border border-green-200/80 bg-white/95 p-2 shadow-sm shadow-green-900/5 backdrop-blur dark:border-green-900/70 dark:bg-[#0f1c15]/95 sm:flex-row sm:items-center"
    >
      <div className="relative flex flex-1 items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Tìm tên sân, cụm sân..."
          className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none dark:text-slate-100"
        />
      </div>

      <div className="hidden h-6 w-px bg-green-100 dark:bg-green-900/70 sm:block" />

      <div className="relative flex items-center sm:w-48">
        <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-green-600 dark:text-green-400" />
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          aria-label="Chọn khu vực"
          className="w-full cursor-pointer appearance-none rounded-xl bg-transparent py-2.5 pl-9 pr-4 text-sm font-medium text-slate-700 outline-none dark:text-slate-200"
        >
          {DISTRICTS.map((item) => (
            <option key={item} value={item} className="dark:bg-slate-900">
              {item}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        className="boobad-cta-gradient inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-green-600/20 transition"
      >
        Tìm sân trống
      </button>
    </form>
  );
}
