import type { ApiResponse, Court, Facility, PaginatedResponse } from "@/types";

export type FacilitySummary = Facility & { courtCount: number };
export type CatalogCourt = Omit<Court, "facilityId"> & { facilityId: Facility };

const apiBase = (
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

async function readData<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error("Catalog API returned " + response.status);
  }
  const body: T = await response.json();
  return body;
}

export async function getFacilities() {
  const response = await fetch(apiBase + "/facilities", { next: { revalidate: 300 } });
  const { data } = await readData<ApiResponse<FacilitySummary[]>>(response);
  return data.map((facility) => ({ ...facility, amenities: facility.amenities ?? [] }));
}

export async function getCourts(query: URLSearchParams) {
  const response = await fetch(apiBase + "/courts?" + query.toString(), { cache: "no-store" });
  if (response.status === 422) return null;
  const result = await readData<PaginatedResponse<CatalogCourt>>(response);
  return { ...result, data: result.data.map((court) => ({ ...court, images: court.images ?? [] })) };
}

export async function getPublicCourtSlugs() {
  const slugs = new Set<string>();
  let page = 1;
  let totalPages: number;
  do {
    const result = await getCourts(new URLSearchParams({ page: String(page), limit: "50" }));
    if (!result) throw new Error("Catalog API rejected the sitemap query");
    for (const { slug } of result.data) slugs.add(slug);
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return [...slugs];
}

export async function getCourt(slug: string) {
  const response = await fetch(apiBase + "/courts/" + encodeURIComponent(slug), {
    next: { revalidate: 300 },
  });
  if (response.status === 404) return null;
  const { data } = await readData<ApiResponse<CatalogCourt>>(response);
  return {
    ...data,
    images: data.images ?? [],
    facilityId: { ...data.facilityId, amenities: data.facilityId.amenities ?? [] },
  };
}

export function siteUrl(path: string) {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const origin = process.env.SITE_URL
    || process.env.NEXT_PUBLIC_SITE_URL
    || (vercelHost ? "https://" + vercelHost : "http://localhost:3000");
  return new URL(path, origin);
}
