import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { Fragment, Suspense } from "react";
import CourtCard from "@/components/courts/CourtCard";
import CourtFilters from "@/components/courts/CourtFilters";
import { getCourts, getFacilities, siteUrl } from "@/lib/catalog";
import { courtQuery, courtsHref, courtSorts, type CourtSearchParams } from "@/lib/court-search";

export const metadata: Metadata = {
  title: "Danh sách sân cầu lông",
  description: "Tìm sân cầu lông theo khu vực, mặt sân, giá mỗi giờ và tiện ích trên ShuttleBook.",
  alternates: { canonical: siteUrl("/courts") },
};

const pageButton = "inline-flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:border-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700";

function pageHref(query: URLSearchParams, page: number) {
  const params = new URLSearchParams(query);
  if (page === 1) params.delete("page");
  else params.set("page", String(page));
  return courtsHref(params);
}

function CourtPagination({ query, page, totalPages }: { query: URLSearchParams; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b);

  return (
    <nav aria-label="Phân trang danh sách sân" className="mt-8 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
      {page > 1 && (
        <Link href={pageHref(query, page - 1)} className={pageButton} aria-label="Trang trước">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Link>
      )}
      {pages.map((number, index) => (
        <Fragment key={number}>
          {index > 0 && number - pages[index - 1] > 1 && <span className="px-1 text-slate-500">…</span>}
          {number === page ? (
            <span aria-current="page" className="inline-grid min-h-10 min-w-10 place-items-center rounded-lg bg-emerald-800 px-2.5 text-sm font-bold text-white">{number}</span>
          ) : (
            <Link aria-label={"Trang " + number} className={pageButton} href={pageHref(query, number)}>{number}</Link>
          )}
        </Fragment>
      ))}
      {page < totalPages && (
        <Link href={pageHref(query, page + 1)} className={pageButton} aria-label="Trang sau">
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}

function CourtSort({ query }: { query: URLSearchParams }) {
  const sortBy = query.get("sortBy") ?? "name";
  const order = query.get("order") ?? "asc";
  const current = courtSorts.find((sort) => sort.by === sortBy && sort.order === order) ?? courtSorts[0];

  return (
    <details className="relative z-30 shrink-0">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-700 [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal className="size-4 text-emerald-800" aria-hidden="true" />
        <span className="sr-only">Sắp xếp: </span>
        {current.label}
        <ChevronDown className="size-4 text-slate-500" aria-hidden="true" />
      </summary>
      <ul className="absolute right-0 z-10 mt-1 min-w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
        {courtSorts.map((sort) => {
          const params = new URLSearchParams(query);
          params.set("sortBy", sort.by);
          params.set("order", sort.order);
          params.delete("page");
          return (
            <li key={sort.label}>
              <Link href={courtsHref(params)} aria-current={sort === current ? "true" : undefined} className={"block rounded-lg px-3 py-2 text-sm hover:bg-emerald-50 " + (sort === current ? "bg-emerald-50 font-semibold text-emerald-900" : "text-slate-700")}>{sort.label}</Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Đang tải danh sách sân" className="grid animate-pulse gap-6 lg:grid-cols-[260px_minmax(0,1fr)] motion-reduce:animate-none">
      <div className="h-12 rounded-2xl border border-slate-200 bg-slate-100 lg:h-[29rem]" />
      <div>
        <div className="mb-5 h-10 w-44 rounded-xl bg-slate-100" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-64 rounded-2xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

async function CourtResults({ query }: { query: URLSearchParams }) {
  const [facilities, results] = await Promise.all([getFacilities().catch(() => []), getCourts(query)]);
  const keyword = query.get("q");
  const outOfRange = results && results.data.length === 0 && results.pagination.total > 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-7">
      <CourtFilters search={query.toString()} facilities={facilities} />
      <section aria-labelledby="court-results" className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="court-results" className="text-lg font-bold tracking-tight sm:text-xl">
              {results ? results.pagination.total + " sân" : "Kết quả tìm kiếm"}
            </h2>
            {keyword && <p className="mt-0.5 wrap-anywhere text-sm text-slate-600">Từ khóa “{keyword}”</p>}
          </div>
          <CourtSort query={query} />
        </div>
        {!results ? (
          <div role="alert" className="grid justify-items-center rounded-2xl border border-amber-200 bg-amber-50 px-6 py-12 text-center">
            <AlertCircle className="mb-3 size-7 text-amber-800" aria-hidden="true" />
            <h3 className="text-lg font-bold">Bộ lọc chưa hợp lệ</h3>
            <p className="mt-2 max-w-sm text-sm text-slate-700">Kiểm tra lại khoảng giá và các lựa chọn, hoặc xóa bộ lọc để tìm lại.</p>
            <Link href="/courts" className="mt-4 font-bold text-emerald-900 underline underline-offset-4">Xóa bộ lọc</Link>
          </div>
        ) : results.data.length === 0 ? (
          <div className="grid justify-items-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
            <Search className="mb-3 size-7 text-emerald-800" aria-hidden="true" />
            <h3 className="text-lg font-bold">{outOfRange ? "Trang này không có sân" : "Không tìm thấy sân phù hợp"}</h3>
            <p className="mt-2 max-w-sm text-sm text-slate-600">
              {outOfRange ? "Quay về trang đầu để xem các sân phù hợp với bộ lọc." : "Thử một tên sân khác, đổi khu vực hoặc bớt điều kiện lọc."}
            </p>
            <Link href={outOfRange ? pageHref(query, 1) : "/courts"} className="mt-4 font-bold text-emerald-900 underline underline-offset-4">
              {outOfRange ? "Về trang 1" : "Xem tất cả sân"}
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {results.data.map((court) => <CourtCard key={court._id} court={court} />)}
            </div>
            <CourtPagination query={query} page={results.pagination.page} totalPages={results.pagination.totalPages} />
          </>
        )}
      </section>
    </div>
  );
}

export default async function CourtsPage({ searchParams }: { searchParams: Promise<CourtSearchParams> }) {
  const query = courtQuery(await searchParams);
  return (
    <div className="bg-[#f7f9f6] font-sans text-slate-950">
      <header className="border-b border-emerald-950/10 bg-[#eaf2e8]">
        <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
          <p className="flex items-center gap-2 text-sm text-emerald-900">
            <Link href="/" className="font-semibold hover:underline">Trang chủ</Link>
            <ChevronRight className="size-4" aria-hidden="true" />
            <span>Danh sách sân</span>
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#123328] sm:text-5xl">Danh sách sân cầu lông</h1>
          <p className="mt-3 max-w-xl text-sm text-slate-700 sm:text-base">Lọc theo khu vực, giá và tiện ích để chọn sân phù hợp.</p>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-14 sm:px-6 sm:pt-8 lg:px-8">
        <Suspense key={query.toString()} fallback={<ResultsSkeleton />}>
          <CourtResults query={query} />
        </Suspense>
      </div>
    </div>
  );
}
