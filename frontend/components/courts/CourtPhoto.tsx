"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useState } from "react";
import { catalogImageUrl } from "@/lib/court-search";

export default function CourtPhoto({
  src, alt, sizes, eager,
}: {
  src?: string;
  alt: string;
  sizes: string;
  eager?: boolean;
}) {
  const imageUrl = catalogImageUrl(src);
  const [failedImage, setFailedImage] = useState<string>();

  if (!imageUrl || imageUrl === failedImage) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-green-50 dark:from-green-950/50 to-green-100 dark:to-green-950 text-green-800 dark:text-green-300">
        <div className="flex flex-col items-center gap-2">
          <ImageOff className="size-5" aria-hidden="true" />
          <span className="text-xs font-medium">Chưa có ảnh</span>
        </div>
      </div>
    );
  }

  return (
    <Image
      src={imageUrl}
      alt={alt}
      fill
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      className="object-cover"
      onError={() => setFailedImage(imageUrl)}
    />
  );
}
