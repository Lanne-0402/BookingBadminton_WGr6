"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import CatalogAdminGate from "@/components/admin/CatalogAdminGate";
import { CatalogError, CatalogVisibility, DeleteCatalogDialog, primaryButton, secondaryButton } from "@/components/admin/CatalogControls";
import FacilityEditor from "@/components/admin/FacilityEditor";
import { adminCatalogKey, deleteFacility, listAdminFacilities } from "@/lib/admin-catalog";
import type { FacilitySummary } from "@/lib/catalog";

type Dialog = { kind: "create" } | { kind: "edit" | "delete"; facility: FacilitySummary };

function FacilitiesTable({ adminId }: { adminId: string }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const key = adminCatalogKey(adminId);
  const facilities = useQuery({
    queryKey: [...key, "facilities"],
    queryFn: ({ signal }) => listAdminFacilities(signal),
    refetchOnMount: "always",
    retry: false,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const needle = search.trim().toLocaleLowerCase("vi");
  const filtered = facilities.data?.filter(({ name, district, address }) =>
    [name, district, address].some((value) => value.toLocaleLowerCase("vi").includes(needle))
  );

  return (
    <section className="font-sans text-foreground">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quản lý cơ sở</h1>
          {facilities.data && !facilities.isError && <p className="mt-1 text-sm text-muted-foreground">{facilities.data.length} cơ sở</p>}
        </div>
        <button type="button" onClick={() => setDialog({ kind: "create" })} disabled={!facilities.data || facilities.isError} className={primaryButton}>
          <Plus className="size-4" aria-hidden="true" /> Thêm cơ sở
        </button>
      </div>
      {facilities.isPending ? (
        <p role="status" className="mt-6 rounded-xl border border-border bg-muted px-4 py-5 text-sm text-muted-foreground">Đang tải danh sách cơ sở…</p>
      ) : facilities.isError ? (
        <div className="mt-6"><CatalogError error={facilities.error} onRetry={() => void facilities.refetch()} /></div>
      ) : (
        <>
          <label className="mt-5 flex max-w-sm items-center gap-2.5 rounded-lg border border-input bg-card px-3 focus-within:outline-2 focus-within:outline-emerald-700">
            <Search className="size-4 shrink-0 text-green-800 dark:text-green-300" aria-hidden="true" />
            <span className="sr-only">Tìm cơ sở</span>
            <input type="search" placeholder="Tìm cơ sở, khu vực hoặc địa chỉ" value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-10 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          </label>
          {filtered?.length ? (
            <div className="mt-4 overflow-x-auto rounded-xl border border-border">
              <table role="table" aria-label="Danh sách cơ sở" className="w-full text-left text-sm">
                <thead className="hidden bg-muted text-xs text-muted-foreground lg:table-header-group">
                  <tr>
                    <th scope="col" className="px-4 py-3">Cơ sở</th>
                    <th scope="col" className="px-4 py-3">Giờ mở cửa</th>
                    <th scope="col" className="px-4 py-3">Hiển thị</th>
                    <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody role="rowgroup" className="divide-y divide-slate-200">
                  {filtered.map((facility) => (
                    <tr role="row" key={facility._id} className="grid grid-cols-2 gap-2 p-4 lg:table-row lg:p-0">
                      <td role="cell" className="col-span-2 min-w-0 lg:px-4 lg:py-4">
                        <p className="font-bold">{facility.name}</p>
                        <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
                          <span>{facility.address} · {facility.district}</span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{facility.courtCount} sân</p>
                      </td>
                      <td role="cell" className="self-center text-xs whitespace-nowrap text-foreground lg:px-4 lg:py-4">{facility.openTime} – {facility.closeTime}</td>
                      <td role="cell" className="justify-self-start lg:px-4 lg:py-4"><CatalogVisibility visible={facility.isActive} /></td>
                      <td role="cell" className="col-span-2 lg:px-4 lg:py-4">
                        <div className="flex flex-wrap justify-start gap-2 lg:flex-nowrap lg:justify-end">
                          <button type="button" aria-label={"Sửa cơ sở " + facility.name} onClick={() => setDialog({ kind: "edit", facility })} className={secondaryButton}>
                            <Pencil className="size-4" aria-hidden="true" /> Sửa
                          </button>
                          {facility.isActive && (
                            <button type="button" aria-label={"Xóa cơ sở " + facility.name} onClick={() => setDialog({ kind: "delete", facility })} className={secondaryButton + " text-rose-700 dark:text-rose-300 hover:border-rose-300 hover:text-rose-800 dark:hover:text-rose-200"}>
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
          ) : (
            <p className="mt-4 rounded-xl border border-border bg-muted px-4 py-5 text-sm text-muted-foreground">
              {needle ? "Không tìm thấy cơ sở phù hợp." : "Chưa có cơ sở nào."}
            </p>
          )}
        </>
      )}

      {dialog && (dialog.kind === "create" || dialog.kind === "edit") && (
        <FacilityEditor facility={dialog.kind === "edit" ? dialog.facility : undefined} refresh={refresh} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "delete" && (
        <DeleteCatalogDialog kind="cơ sở" name={dialog.facility.name} remove={() => deleteFacility(dialog.facility._id)} refresh={refresh} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}

export default function AdminFacilitiesPage() {
  return <CatalogAdminGate title="Quản lý cơ sở">{(adminId) => <FacilitiesTable key={adminId} adminId={adminId} />}</CatalogAdminGate>;
}
