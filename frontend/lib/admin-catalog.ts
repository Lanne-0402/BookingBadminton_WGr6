import { isAxiosError } from "axios";
import api from "@/lib/api";
import type { CatalogCourt, FacilitySummary } from "@/lib/catalog";
import type { ApiResponse, Court, Facility, PaginatedResponse } from "@/types";

export type FacilityInput = Pick<Facility, "name" | "district" | "address" | "openTime" | "closeTime" | "amenities" | "description" | "coverImage"> & { slug?: string };
export type CourtInput = Pick<Court, "name" | "surfaceType" | "pricePerHour" | "peakPricePerHour" | "description" | "status"> & {
  facilityId: string;
  slug?: string;
};

export const adminCatalogKey = (adminId: string) => ["admin-catalog", adminId] as const;

export async function listAdminFacilities(signal?: AbortSignal) {
  const { data } = await api.get<ApiResponse<FacilitySummary[]>>("/facilities", {
    params: { includeInactive: true },
    signal,
  });
  return data.data;
}

export async function listAdminCourts(filters: { q: string; facilityId: string; page: number }, signal?: AbortSignal) {
  const { data } = await api.get<PaginatedResponse<CatalogCourt>>("/courts", {
    params: {
      includeInactive: true,
      q: filters.q || undefined,
      facilityId: filters.facilityId || undefined,
      page: filters.page,
      limit: 10,
    },
    signal,
  });
  return data;
}

export function changedCatalogFields<T extends object>(values: T, dirty: Partial<Record<keyof T, boolean>>): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([field]) => dirty[field as keyof T])) as Partial<T>;
}

export async function saveFacility(input: Partial<FacilityInput>, facilityId?: string) {
  if (facilityId) return api.put("/facilities/" + facilityId, input);
  return api.post("/facilities", input);
}

export async function saveCourt(input: Partial<CourtInput>, courtId?: string) {
  if (courtId) return api.put("/courts/" + courtId, input);
  return api.post("/courts", input);
}

export async function deleteFacility(facilityId: string) {
  await api.delete("/facilities/" + facilityId);
}

export async function deleteCourt(courtId: string) {
  await api.delete("/courts/" + courtId);
}

export async function uploadCourtImages(courtId: string, files: File[]) {
  const form = new FormData();
  files.forEach((file) => form.append("images", file));
  const { data } = await api.postForm<ApiResponse<Court>>("/courts/" + courtId + "/images", form);
  return data.data;
}

type CatalogApiError = { message?: string; errors?: { field: string; message: string }[] };

export function catalogValidationIssues(error: unknown) {
  if (!isAxiosError<CatalogApiError>(error) || error.response?.status !== 422) return [];
  const issues = error.response.data?.errors;
  return Array.isArray(issues) ? issues : [];
}

export function describeCatalogError(error: unknown) {
  if (!isAxiosError<CatalogApiError>(error)) {
    return { message: "Thao tác chưa thành công. Vui lòng thử lại.", conflict: false };
  }
  const status = error.response?.status;
  const body = error.response?.data;
  const fieldMessages = Array.isArray(body?.errors) ? body.errors.map(({ message }) => message).filter(Boolean) : [];
  const message = fieldMessages.length
    ? [...new Set(fieldMessages)].join(". ")
    : body?.message;
  return {
    message: status === 500
      ? "Máy chủ chưa thể xử lý yêu cầu. Vui lòng thử lại."
      : message || "Không thể kết nối với API quản trị. Vui lòng thử lại.",
    conflict: status === 409,
  };
}
