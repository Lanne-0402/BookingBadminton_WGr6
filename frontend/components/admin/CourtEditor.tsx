"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { changedCatalogFields, saveCourt, type CourtInput } from "@/lib/admin-catalog";
import type { CatalogCourt, FacilitySummary } from "@/lib/catalog";
import { surfaceLabels } from "@/lib/court-search";
import { CatalogDialog, CatalogError, CatalogField, catalogInput, catalogSuccess, primaryButton, secondaryButton, useCatalogFormErrors } from "./CatalogControls";

const courtFields = ["name", "slug", "facilityId", "surfaceType", "status", "pricePerHour", "peakPricePerHour", "description"] as const;

export default function CourtEditor({ court, facilities, refresh, onClose }: {
  court?: CatalogCourt;
  facilities: FacilitySummary[];
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const schema = z.object({
    name: z.string().trim().min(1, "Nhập tên sân."),
    slug: z.string().trim().refine(
      (value) => !value || value === court?.slug || /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value),
      "Slug chỉ gồm chữ không dấu, số và dấu gạch nối."
    ),
    facilityId: z.string().min(1, "Chọn cơ sở cho sân."),
    surfaceType: z.enum(["THAM_PVC", "SAN_GO", "TIEU_CHUAN"]),
    status: z.enum(["ACTIVE", "MAINTENANCE"]),
    pricePerHour: z.number({ error: "Nhập giá giờ thường." }).min(10000, "Giá tối thiểu là 10.000 ₫."),
    peakPricePerHour: z.number({ error: "Nhập giá giờ cao điểm." }).min(10000, "Giá tối thiểu là 10.000 ₫."),
    description: z.string().trim(),
  });
  type Values = z.infer<typeof schema>;
  const choices = facilities.filter(({ _id, isActive }) => isActive || _id === court?.facilityId._id);

  const { register, handleSubmit, setError, formState: { errors, dirtyFields } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: court?.name ?? "",
      slug: court?.slug ?? "",
      facilityId: court?.facilityId._id ?? "",
      surfaceType: court?.surfaceType ?? "THAM_PVC",
      status: court?.status ?? "ACTIVE",
      pricePerHour: court?.pricePerHour,
      peakPricePerHour: court?.peakPricePerHour,
      description: court?.description ?? "",
    },
  });

  const save = useMutation({
    mutationFn: (input: Partial<CourtInput>) => saveCourt(input, court?._id),
    onSuccess: async () => {
      await refresh();
      catalogSuccess(court ? "Đã cập nhật sân" : "Đã thêm sân");
      onClose();
    },
  });
  const showErrorSummary = useCatalogFormErrors(save.error, courtFields, setError);

  const submit = handleSubmit(({ slug, ...fields }) => {
    const input: CourtInput = {
      ...fields,
      ...(slug && slug !== court?.slug ? { slug } : {}),
    };
    const changes = court ? changedCatalogFields(input, dirtyFields) : input;
    if (Object.keys(changes).length > 0) save.mutate(changes);
    else onClose();
  });

  return (
    <CatalogDialog title={court ? "Sửa sân" : "Thêm sân"} onClose={onClose} busy={save.isPending}>
      <form noValidate onSubmit={submit} className="space-y-4">
        {showErrorSummary && <CatalogError error={save.error} />}
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CatalogField id="court-name" label="Tên sân" error={errors.name?.message}>
            <input id="court-name" className={catalogInput} {...register("name")} aria-invalid={!!errors.name} aria-describedby={errors.name ? "court-name-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="court-slug" label="Slug" error={errors.slug?.message} hint={court ? "Để trống để giữ slug hiện tại." : "Có thể để trống để hệ thống tự tạo."}>
            <input id="court-slug" className={catalogInput} {...register("slug")} aria-invalid={!!errors.slug} aria-describedby="court-slug-help" />
          </CatalogField>
          <CatalogField id="court-facility" label="Cơ sở" error={errors.facilityId?.message} className="sm:col-span-2">
            <select id="court-facility" className={catalogInput} {...register("facilityId")} aria-invalid={!!errors.facilityId} aria-describedby={errors.facilityId ? "court-facility-help" : undefined} aria-required="true">
              <option value="">Chọn cơ sở</option>
              {choices.map(({ _id, name, isActive }) => <option key={_id} value={_id}>{name}{!isActive && " (đã ẩn)"}</option>)}
            </select>
          </CatalogField>
          <CatalogField id="court-surface" label="Mặt sân" error={errors.surfaceType?.message}>
            <select id="court-surface" className={catalogInput} {...register("surfaceType")} aria-invalid={!!errors.surfaceType} aria-describedby={errors.surfaceType ? "court-surface-help" : undefined}>
              {Object.entries(surfaceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </CatalogField>
          <CatalogField id="court-status" label="Trạng thái sân" error={errors.status?.message}>
            <select id="court-status" className={catalogInput} {...register("status")} aria-invalid={!!errors.status} aria-describedby={errors.status ? "court-status-help" : undefined}>
              <option value="ACTIVE">Hoạt động</option>
              <option value="MAINTENANCE">Bảo trì</option>
            </select>
          </CatalogField>
          <CatalogField id="court-price" label="Giá giờ thường (₫)" error={errors.pricePerHour?.message}>
            <input id="court-price" type="number" min={10000} step="any" className={catalogInput} {...register("pricePerHour", { valueAsNumber: true })} aria-invalid={!!errors.pricePerHour} aria-describedby={errors.pricePerHour ? "court-price-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="court-peak" label="Giá cao điểm (₫)" error={errors.peakPricePerHour?.message}>
            <input id="court-peak" type="number" min={10000} step="any" className={catalogInput} {...register("peakPricePerHour", { valueAsNumber: true })} aria-invalid={!!errors.peakPricePerHour} aria-describedby={errors.peakPricePerHour ? "court-peak-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="court-description" label="Mô tả" error={errors.description?.message} className="sm:col-span-2">
            <textarea id="court-description" rows={3} className={catalogInput} {...register("description")} aria-invalid={!!errors.description} aria-describedby={errors.description ? "court-description-help" : undefined} />
          </CatalogField>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={save.isPending} className={secondaryButton}>Hủy</button>
          <button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Đang lưu…" : "Lưu sân"}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}
