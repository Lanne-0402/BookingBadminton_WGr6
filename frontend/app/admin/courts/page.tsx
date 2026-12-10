"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Images, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import CatalogAdminGate from "@/components/admin/CatalogAdminGate";
import { CatalogError, CatalogVisibility, DeleteCatalogDialog, catalogInput, primaryButton, secondaryButton } from "@/components/admin/CatalogControls";
import CourtEditor from "@/components/admin/CourtEditor";
import CourtImageUpload from "@/components/admin/CourtImageUpload";
import { adminCatalogKey, deleteCourt, listAdminCourts, listAdminFacilities } from "@/lib/admin-catalog";
import type { CatalogCourt } from "@/lib/catalog";
import { formatCourtPrice, surfaceLabels } from "@/lib/court-search";

type Dialog = { kind: "create" } | { kind: "edit" | "delete" | "images"; court: CatalogCourt };

function CourtsTable({ adminId }: { adminId: string }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [filters, setFilters] = useState({ q: "", facilityId: "", page: 1 });
  const queryClient = useQueryClient();
  const key = adminCatalogKey(adminId);
  const facilities = useQuery({
    queryKey: [...key, "facilities"],
    queryFn: ({ signal }) => listAdminFacilities(signal),
    refetchOnMount: "always",
    retry: false,
  });
  const courts = useQuery({
    queryKey: [...key, "courts", filters],
    queryFn: ({ signal }) => listAdminCourts(filters, signal),
    refetchOnMount: "always",
    retry: false,
  });
  const activeFacilities = facilities.data?.some(({ isActive }) => isActive);
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  return (
    <section className="font-sans text-foreground">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quản lý sân</h1>
          {courts.data && !courts.isError && <p className="mt-1 text-sm text-muted-foreground">{courts.data.pagination.total} sân{filters.q || filters.facilityId ? " phù hợp" : ""}</p>}
        </div>
        <button type="button" onClick={() => setDialog({ kind: "create" })} disabled={!activeFacilities || facilities.isError || courts.isError} className={primaryButton}>
          <Plus className="size-4" aria-hidden="true" /> Thêm sân
        </button>
      </div>

      {facilities.isError && (
        <div className="mt-5"><CatalogError error={facilities.error} onRetry={() => void facilities.refetch()} /></div>
      )}
      {facilities.isSuccess && !activeFacilities && (
        <p className="mt-4 text-sm text-foreground">
          Cần một cơ sở đang hiển thị để thêm sân.{" "}
          <Link href="/admin/facilities" className="font-bold text-green-800 dark:text-green-300 underline underline-offset-4">Quản lý cơ sở</Link>
        </p>
      )}
      <form onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setFilters({ q: String(form.get("q") ?? "").trim(), facilityId: String(form.get("facilityId") ?? ""), page: 1 });
      }} className="mt-5 flex flex-wrap items-end gap-2">
        <label className="min-w-40 flex-1 space-y-1 text-sm font-semibold text-foreground">
          Tên sân
          <input type="search" name="q" defaultValue={filters.q} placeholder="Tìm theo tên sân" className={catalogInput} />
        </label>
        <label className="min-w-40 flex-1 space-y-1 text-sm font-semibold text-foreground">
          Cơ sở
          <select name="facilityId" defaultValue={filters.facilityId} className={catalogInput}>
            <option value="">Tất cả cơ sở</option>
            {facilities.data?.map(({ _id, name, isActive }) => <option key={_id} value={_id}>{name}{!isActive && " (đã ẩn)"}</option>)}
          </select>
        </label>
        <button type="submit" className={secondaryButton}><Search className="size-4" aria-hidden="true" /> Tìm</button>
      </form>
      {courts.isPending ? (
        <p role="status" className="mt-4 rounded-xl border border-border bg-muted px-4 py-5 text-sm text-muted-foreground">Đang tải danh sách sân…</p>
      ) : courts.isError ? (
        <div className="mt-4"><CatalogError error={courts.error} onRetry={() => void courts.refetch()} /></div>
      ) : courts.data.data.length ? (
        <>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table role="table" aria-label="Danh sách sân" className="w-full text-left text-sm">
              <thead className="hidden bg-muted text-xs text-muted-foreground lg:table-header-group">
                <tr>
                  <th scope="col" className="px-4 py-3">Sân</th>
                  <th scope="col" className="px-4 py-3">Giá mỗi giờ</th>
                  <th scope="col" className="px-4 py-3">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-slate-200">
                {courts.data.data.map((court) => (
                  <tr role="row" key={court._id} className="grid grid-cols-2 gap-2 p-4 lg:table-row lg:p-0">
                    <td role="cell" className="col-span-2 min-w-0 lg:px-4 lg:py-4">
                      <p className="font-bold">{court.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{court.facilityId.name} · {surfaceLabels[court.surfaceType]}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{court.images?.length ?? 0} ảnh</p>
                    </td>
                    <td role="cell" className="self-center text-xs whitespace-nowrap text-foreground lg:px-4 lg:py-4">
                      <p>{formatCourtPrice(court.pricePerHour)} thường</p>
                      <p className="mt-1 text-muted-foreground">{formatCourtPrice(court.peakPricePerHour)} cao điểm</p>
                    </td>
                    <td role="cell" className="self-center lg:px-4 lg:py-4">
                      <CatalogVisibility visible={court.isActive} maintenance={court.status === "MAINTENANCE"} />
                    </td>
                    <td role="cell" className="col-span-2 lg:px-4 lg:py-4">
                      <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                        <button type="button" aria-label={"Sửa sân " + court.name} disabled={!facilities.data || facilities.isError} onClick={() => setDialog({ kind: "edit", court })} className={secondaryButton}>
                          <Pencil className="size-4" aria-hidden="true" /> Sửa
                        </button>
                        <button type="button" aria-label={"Ảnh sân " + court.name} onClick={() => setDialog({ kind: "images", court })} className={secondaryButton}>
                          <Images className="size-4" aria-hidden="true" /> Ảnh
                        </button>
                        {court.isActive && (
                          <button type="button" aria-label={"Xóa sân " + court.name} onClick={() => setDialog({ kind: "delete", court })} className={secondaryButton + " text-rose-700 dark:text-rose-300 hover:border-rose-300 hover:text-rose-800 dark:hover:text-rose-200"}>
                            <Trash2 className="size-4" aria-hidden="true" /> Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {courts.data.pagination.totalPages > 1 && (
            <nav aria-label="Phân trang quản lý sân" className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" aria-label="Trang trước" className={secondaryButton} disabled={filters.page === 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              <span className="px-1 text-sm text-muted-foreground">Trang {courts.data.pagination.page} / {courts.data.pagination.totalPages}</span>
              <button type="button" aria-label="Trang sau" className={secondaryButton} disabled={filters.page >= courts.data.pagination.totalPages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </nav>
          )}
        </>
      ) : (
        <div className="mt-4 rounded-xl border border-border bg-muted px-4 py-5 text-sm text-muted-foreground">
          <p>{courts.data.pagination.total ? "Trang này không còn sân." : "Không tìm thấy sân phù hợp."}</p>
          {filters.page > 1 && <button type="button" className="mt-2 cursor-pointer font-bold text-green-800 dark:text-green-300 underline" onClick={() => setFilters({ ...filters, page: 1 })}>Về trang đầu</button>}
        </div>
      )}

      {dialog && (dialog.kind === "create" || dialog.kind === "edit") && (
        <CourtEditor court={dialog.kind === "edit" ? dialog.court : undefined} facilities={facilities.data ?? []} refresh={refresh} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "images" && <CourtImageUpload court={dialog.court} refresh={refresh} onClose={() => setDialog(null)} />}
      {dialog?.kind === "delete" && (
        <DeleteCatalogDialog kind="sân" name={dialog.court.name} remove={() => deleteCourt(dialog.court._id)} refresh={refresh} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}

export default function AdminCourtsPage() {
  return <CatalogAdminGate title="Quản lý sân">{(adminId) => <CourtsTable key={adminId} adminId={adminId} />}</CatalogAdminGate>;
}
