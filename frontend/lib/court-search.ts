import type { CatalogCourt } from "@/lib/catalog";
import type { CourtStatus, FavoriteCourt, SurfaceType } from "@/types";

export function favoriteCourtSnapshot(court: CatalogCourt, image: string | undefined): FavoriteCourt {
  return {
    _id: court._id,
    slug: court.slug,
    name: court.name,
    facilityName: court.facilityId.name,
    district: court.facilityId.district,
    surfaceType: court.surfaceType,
    pricePerHour: court.pricePerHour,
    peakPricePerHour: court.peakPricePerHour,
    image,
  };
}

export const surfaceLabels: Record<SurfaceType, string> = {
  THAM_PVC: "Thảm PVC",
  SAN_GO: "Sàn gỗ",
  TIEU_CHUAN: "Tiêu chuẩn",
};

export const courtStatusLabels: Record<CourtStatus, string> = {
  ACTIVE: "Đang hoạt động",
  MAINTENANCE: "Đang bảo trì",
};

export const courtSorts = [
  { by: "name", order: "asc", label: "Tên A–Z" },
  { by: "name", order: "desc", label: "Tên Z–A" },
  { by: "price", order: "asc", label: "Giá thấp đến cao" },
  { by: "price", order: "desc", label: "Giá cao đến thấp" },
] as const;

export type CourtSearchParams = Record<string, string | string[] | undefined>;

export function courtQuery(input: CourtSearchParams) {
  const query = new URLSearchParams();
  const keys = ["q", "facilityId", "district", "surfaceType", "minPrice", "maxPrice", "sortBy", "order", "page", "limit"];
  for (const key of keys) {
    const selected = input[key];
    const value = (Array.isArray(selected) ? selected[0] : selected)?.trim();
    if (value) query.set(key, value);
  }
  const amenities = [input.amenities].flat().map((value) => value?.trim()).filter(Boolean);
  for (const amenity of new Set(amenities)) {
    if (amenity) query.append("amenities", amenity);
  }
  return query;
}

export function courtsHref(query = new URLSearchParams()) {
  const search = query.toString();
  return search ? "/courts?" + search : "/courts";
}

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
export const formatCourtPrice = (price: number) => currency.format(price);

export function catalogImageUrl(src?: string) {
  if (!src) return undefined;
  try {
    const url = new URL(src);
    if (
      url.protocol === "https:" && !url.port && !url.username && !url.password &&
      ["res.cloudinary.com", "images.unsplash.com"].includes(url.hostname)
    ) {
      return url.toString();
    }
  } catch {
    return undefined;
  }
}
