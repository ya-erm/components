"use client";

import Image from "next/image";
import { useState } from "react";
import { previewUrl } from "@/lib/photo-preview";

export function PhotoPreview({ src, alt, className }: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState<string>();
  const preview = previewUrl(src, process.env.NEXT_PUBLIC_PHOTO_STORAGE);
  const usePreview = preview !== src && failed !== preview;
  return (
    <Image
      unoptimized
      fill
      src={usePreview ? preview : src}
      alt={alt}
      className={className}
      onError={usePreview ? () => setFailed(preview) : undefined}
    />
  );
}
