"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { changedCatalogFields, saveFacility, type FacilityInput } from "@/lib/admin-catalog";
import type { Facility } from "@/types";
import { CatalogDialog, CatalogError, CatalogField, catalogInput, catalogSuccess, primaryButton, secondaryButton, useCatalogFormErrors } from "./CatalogControls";

const openingHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0") + ":00");
const closingHours = [...openingHours.slice(1), "24:00"];
const facilityFields = ["name", "district", "slug", "address", "openTime", "closeTime", "amenities", "description", "coverImage"] as const;

export default function FacilityEditor({ facility, refresh, onClose }: {
  facility?: Facility;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const schema = z.object({
    name: z.string().trim().min(1, "Nhập tên cơ sở."),
    slug: z.string().trim().refine(
      (value) => !value || value === facility?.slug || /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value),
      "Slug chỉ gồm chữ không dấu, số và dấu gạch nối."
    ),
    district: z.string().trim().min(1, "Nhập khu vực."),
    address: z.string().trim().min(1, "Nhập địa chỉ."),
    openTime: z.string(),
    closeTime: z.string(),
    amenities: z.string(),
    description: z.string().trim(),
    coverImage: z.string().trim(),
  }).refine(
    ({ openTime, closeTime }) => (openTime === facility?.openTime && closeTime === facility?.closeTime)
      || (openingHours.includes(openTime) && closingHours.includes(closeTime) && closeTime > openTime),
    { path: ["closeTime"], message: "Chọn giờ đóng cửa sau giờ mở cửa." }
  );
  type Values = z.infer<typeof schema>;

  const { register, handleSubmit, setError, formState: { errors, dirtyFields } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: facility?.name ?? "",
      slug: facility?.slug ?? "",
      district: facility?.district ?? "",
      address: facility?.address ?? "",
      openTime: facility?.openTime ?? "05:00",
      closeTime: facility?.closeTime ?? "23:00",
      amenities: facility?.amenities?.join("\n") ?? "",
      description: facility?.description ?? "",
      coverImage: facility?.coverImage ?? "",
    },
  });

  const save = useMutation({
    mutationFn: (input: Partial<FacilityInput>) => saveFacility(input, facility?._id),
    onSuccess: async () => {
      await refresh();
      catalogSuccess(facility ? "Đã cập nhật cơ sở" : "Đã thêm cơ sở");
      onClose();
    },
  });
  const showErrorSummary = useCatalogFormErrors(save.error, facilityFields, setError);

  const submit = handleSubmit(({ slug, amenities, ...fields }) => {
    const input: FacilityInput = {
      ...fields,
      ...(slug && slug !== facility?.slug ? { slug } : {}),
      amenities: [...new Set(amenities.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean))],
    };
    const changes = facility ? changedCatalogFields(input, dirtyFields) : input;
    if (Object.keys(changes).length > 0) save.mutate(changes);
    else onClose();
  });

  return (
    <CatalogDialog title={facility ? "Sửa cơ sở" : "Thêm cơ sở"} onClose={onClose} busy={save.isPending}>
      <form noValidate onSubmit={submit} className="space-y-4">
        {showErrorSummary && <CatalogError error={save.error} />}
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CatalogField id="facility-name" label="Tên cơ sở" error={errors.name?.message} className="sm:col-span-2">
            <input id="facility-name" className={catalogInput} {...register("name")} aria-invalid={!!errors.name} aria-describedby={errors.name ? "facility-name-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="facility-district" label="Khu vực" error={errors.district?.message}>
            <input id="facility-district" className={catalogInput} {...register("district")} aria-invalid={!!errors.district} aria-describedby={errors.district ? "facility-district-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="facility-slug" label="Slug" error={errors.slug?.message} hint={facility ? "Để trống để giữ slug hiện tại." : "Có thể để trống để hệ thống tự tạo."}>
            <input id="facility-slug" className={catalogInput} {...register("slug")} aria-invalid={!!errors.slug} aria-describedby="facility-slug-help" />
          </CatalogField>
          <CatalogField id="facility-address" label="Địa chỉ" error={errors.address?.message} className="sm:col-span-2">
            <input id="facility-address" className={catalogInput} {...register("address")} aria-invalid={!!errors.address} aria-describedby={errors.address ? "facility-address-help" : undefined} aria-required="true" />
          </CatalogField>
          <CatalogField id="facility-open" label="Giờ mở cửa" error={errors.openTime?.message}>
            <select id="facility-open" className={catalogInput} {...register("openTime")} aria-invalid={!!errors.openTime} aria-describedby={errors.openTime ? "facility-open-help" : undefined}>
              {facility && !openingHours.includes(facility.openTime) && <option>{facility.openTime}</option>}
              {openingHours.map((hour) => <option key={hour}>{hour}</option>)}
            </select>
          </CatalogField>
          <CatalogField id="facility-close" label="Giờ đóng cửa" error={errors.closeTime?.message}>
            <select id="facility-close" className={catalogInput} {...register("closeTime")} aria-invalid={!!errors.closeTime} aria-describedby={errors.closeTime ? "facility-close-help" : undefined}>
              {facility && !closingHours.includes(facility.closeTime) && <option>{facility.closeTime}</option>}
              {closingHours.map((hour) => <option key={hour}>{hour}</option>)}
            </select>
          </CatalogField>
          <CatalogField id="facility-amenities" label="Tiện ích" error={errors.amenities?.message} hint="Mỗi dòng một tiện ích.">
            <textarea id="facility-amenities" rows={3} className={catalogInput} {...register("amenities")} aria-invalid={!!errors.amenities} aria-describedby="facility-amenities-help" />
          </CatalogField>
          <CatalogField id="facility-description" label="Mô tả" error={errors.description?.message}>
            <textarea id="facility-description" rows={3} className={catalogInput} {...register("description")} aria-invalid={!!errors.description} aria-describedby={errors.description ? "facility-description-help" : undefined} />
          </CatalogField>
          <CatalogField id="facility-cover" label="URL ảnh bìa" error={errors.coverImage?.message} className="sm:col-span-2">
            <input id="facility-cover" type="url" className={catalogInput} {...register("coverImage")} placeholder="https://…" aria-invalid={!!errors.coverImage} aria-describedby={errors.coverImage ? "facility-cover-help" : undefined} />
          </CatalogField>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={save.isPending} className={secondaryButton}>Hủy</button>
          <button type="submit" disabled={save.isPending} className={primaryButton}>{save.isPending ? "Đang lưu…" : "Lưu cơ sở"}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}
