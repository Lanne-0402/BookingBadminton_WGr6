"use client";

import { useMutation } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState } from "react";
import CourtPhoto from "@/components/courts/CourtPhoto";
import { uploadCourtImages } from "@/lib/admin-catalog";
import type { CatalogCourt } from "@/lib/catalog";
import { CatalogDialog, CatalogError, catalogSuccess, primaryButton, secondaryButton } from "./CatalogControls";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageBytes = 5 * 1024 * 1024;

export default function CourtImageUpload({ court, refresh, onClose }: {
  court: CatalogCourt;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [selectionError, setSelectionError] = useState("");
  const savedImages = court.images ?? [];
  const upload = useMutation({
    mutationFn: (selected: File[]) => uploadCourtImages(court._id, selected),
    onSuccess: async () => {
      await refresh();
      catalogSuccess("Đã tải ảnh sân lên");
      onClose();
    },
  });

  function selectFiles(selected: File[]) {
    upload.reset();
    setFiles(selected);
    if (selected.length > 5) {
      setSelectionError("Mỗi lượt chỉ chọn tối đa 5 ảnh.");
    } else if (selected.some((file) => !imageTypes.includes(file.type))) {
      setSelectionError("Chỉ chọn ảnh JPEG, PNG hoặc WebP.");
    } else if (selected.some((file) => file.size >= maxImageBytes || file.size === 0)) {
      setSelectionError("Mỗi ảnh phải có nội dung và nhỏ hơn 5 MiB.");
    } else {
      setSelectionError("");
    }
  }

  return (
    <CatalogDialog title="Ảnh sân" onClose={onClose} busy={upload.isPending}>
      <p className="mb-4 text-sm font-semibold text-foreground">{court.name} · {savedImages.length} ảnh đã lưu</p>
      {savedImages.length > 0 && (
        <ul className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Ảnh đã lưu">
          {savedImages.map((src, index) => (
            <li key={src + index} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border">
              <CourtPhoto src={src} alt={"Ảnh " + (index + 1) + " của sân " + court.name} sizes="100px" />
            </li>
          ))}
        </ul>
      )}
      {court.isActive && <form onSubmit={(event) => {
        event.preventDefault();
        if (files.length && !selectionError && !upload.isPending) upload.mutate(files);
      }} className="space-y-4">
        {upload.error && <CatalogError error={upload.error} />}
        <div className="rounded-xl border border-dashed border-emerald-300 bg-green-50/50 dark:bg-green-950/45 p-4">
          <label htmlFor="court-image-files" className="block text-sm font-bold text-green-950 dark:text-green-100">Chọn ảnh sân</label>
          <input
            id="court-image-files"
            type="file"
            multiple
            accept={imageTypes.join(",")}
            disabled={upload.isPending}
            aria-describedby="court-image-guide"
            aria-invalid={!!selectionError}
            onChange={(event) => selectFiles(Array.from(event.target.files ?? []))}
            className="mt-2 block w-full text-sm text-foreground file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-2 file:font-semibold file:text-emerald-900 disabled:opacity-50"
          />
          <p id="court-image-guide" className="mt-2 text-xs text-muted-foreground">JPEG, PNG hoặc WebP. Tối đa 5 ảnh, mỗi ảnh dưới 5 MiB.</p>
          {selectionError ? <p className="mt-2 text-sm text-rose-700 dark:text-rose-300" role="alert">{selectionError}</p> : files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-foreground" aria-label="Ảnh đã chọn">
              {files.map((file, index) => <li key={file.name + index} className="wrap-anywhere">{file.name}</li>)}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={upload.isPending} className={secondaryButton}>Đóng</button>
          <button type="submit" disabled={!files.length || !!selectionError || upload.isPending} className={primaryButton}>
            <Upload className="size-4" aria-hidden="true" /> {upload.isPending ? "Đang tải lên…" : "Tải ảnh lên"}
          </button>
        </div>
      </form>}
    </CatalogDialog>
  );
}
