"use client";

import Form from "next/form";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { FacilitySummary } from "@/lib/catalog";
import { surfaceLabels } from "@/lib/court-search";

const fieldClass = "mt-1.5 min-h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm font-normal text-foreground focus:border-emerald-600 focus:outline-emerald-600";

export default function CourtFilters({ search, facilities }: {
  search: string;
  facilities: FacilitySummary[];
}) {
  const [expanded, setExpanded] = useState(false);
  const query = new URLSearchParams(search);
  const selectedDistrict = query.get("district") ?? "";
  const selectedFacility = query.get("facilityId") ?? "";
  const selectedAmenities = query.getAll("amenities");
  const districts = [...new Set(facilities.map(({ district }) => district).concat(selectedDistrict))]
    .filter(Boolean).sort((a, b) => a.localeCompare(b, "vi"));
  const amenities = [...new Set(facilities.flatMap((facility) => facility.amenities).concat(selectedAmenities))]
    .sort((a, b) => a.localeCompare(b, "vi"));
  const filterCount = ["q", "facilityId", "district", "surfaceType", "minPrice", "maxPrice"]
    .filter((key) => query.has(key)).length + selectedAmenities.length;

  return (
    <aside className="self-start rounded-2xl border border-border bg-card">
      <button
        type="button"
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-emerald-600 lg:hidden"
        aria-expanded={expanded}
        aria-controls="court-filters"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden="true" /> Bộ lọc</span>
        <span className="text-green-800 dark:text-green-300">{filterCount ? filterCount + " đã chọn" : expanded ? "Thu gọn" : "Mở bộ lọc"}</span>
      </button>
      <div id="court-filters" className={(expanded ? "block" : "hidden") + " border-t border-border p-4 lg:block lg:border-t-0 lg:p-5"}>
        <h2 className="hidden items-center gap-2 text-base font-bold lg:flex">
          <SlidersHorizontal className="size-4 text-green-700 dark:text-green-300" aria-hidden="true" /> Bộ lọc
        </h2>
        <Form action="/courts" className="space-y-4 lg:mt-5">
          <label className="block text-sm font-semibold">
            Tên sân
            <span className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 mt-0.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input type="search" name="q" defaultValue={query.get("q") ?? ""} placeholder="Ví dụ: Sân A1" className={fieldClass + " pl-9"} />
            </span>
          </label>
          <label className="block text-sm font-semibold">
            Khu vực
            <select name="district" defaultValue={selectedDistrict} className={fieldClass}>
              <option value="">Tất cả khu vực</option>
              {districts.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Cơ sở
            <select name="facilityId" defaultValue={selectedFacility} className={fieldClass}>
              <option value="">Tất cả cơ sở</option>
              {selectedFacility && !facilities.some(({ _id }) => _id === selectedFacility) && (
                <option value={selectedFacility}>Cơ sở đã chọn</option>
              )}
              {facilities.map(({ _id, name }) => <option key={_id} value={_id}>{name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Mặt sân
            <select name="surfaceType" defaultValue={query.get("surfaceType") ?? ""} className={fieldClass}>
              <option value="">Tất cả mặt sân</option>
              {Object.entries(surfaceLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <fieldset className="min-w-0">
            <legend className="text-sm font-semibold">Giá giờ thường (₫)</legend>
            <div className="grid grid-cols-2 gap-2">
              <input aria-label="Giá tối thiểu" name="minPrice" type="number" min="0" step="any" defaultValue={query.get("minPrice") ?? ""} placeholder="Từ" className={fieldClass + " min-w-0"} />
              <input aria-label="Giá tối đa" name="maxPrice" type="number" min="0" step="any" defaultValue={query.get("maxPrice") ?? ""} placeholder="Đến" className={fieldClass + " min-w-0"} />
            </div>
          </fieldset>
          {amenities.length > 0 && (
            <fieldset className="border-t border-border pt-2">
              <legend className="pr-2 text-sm font-semibold">Tiện ích</legend>
              <div className="grid grid-cols-2 gap-x-3 lg:grid-cols-1">
                {amenities.map((amenity) => (
                  <label key={amenity} className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                    <input type="checkbox" name="amenities" value={amenity} defaultChecked={selectedAmenities.includes(amenity)} className="size-4 accent-emerald-700" />
                    {amenity}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {["sortBy", "order", "limit"].map((key) => query.has(key) && (
            <input key={key} type="hidden" name={key} value={query.get(key) ?? ""} />
          ))}
          <div className="flex flex-col gap-2 pt-1">
            <button type="submit" className="min-h-10 cursor-pointer rounded-lg bg-emerald-800 px-3 py-2 text-sm font-bold text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
              Áp dụng bộ lọc
            </button>
            {filterCount > 0 && (
              <Link href="/courts" className="rounded-lg py-2 text-center text-sm font-semibold text-muted-foreground hover:text-green-800 dark:hover:text-green-300">Xóa bộ lọc</Link>
            )}
          </div>
        </Form>
      </div>
    </aside>
  );
}
