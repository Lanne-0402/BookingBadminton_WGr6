"use client";

import { useState } from "react";
import CourtPhoto from "./CourtPhoto";

export default function CourtGallery({ images, courtName }: { images: string[]; courtName: string }) {
  const [selected, setSelected] = useState(0);
  const activeIndex = images[selected] ? selected : 0;
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-border bg-green-100 dark:bg-green-950/70">
        <CourtPhoto src={images[activeIndex]} alt={"Ảnh sân " + courtName} sizes="(min-width: 1024px) 760px, 100vw" eager />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto p-0.5 pb-2" aria-label="Chọn ảnh sân">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              aria-label={"Xem ảnh " + (index + 1)}
              aria-pressed={index === activeIndex}
              onClick={() => setSelected(index)}
              className={"relative aspect-[4/3] w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-green-50 dark:bg-green-950/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:w-24 " + (index === activeIndex ? "border-emerald-700 ring-2 ring-emerald-700" : "border-border")}
            >
              <CourtPhoto src={image} alt="" sizes="96px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
