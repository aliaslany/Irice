"use client";

import { useState } from "react";

interface ProductGalleryProps {
  title: string;
  heroImageUrl: string | null;
  galleryImageUrls?: string[] | null;
}

export function ProductGallery({
  title,
  heroImageUrl,
  galleryImageUrls = [],
}: ProductGalleryProps) {
  // Combine hero image and gallery images, removing duplicates and nulls
  const allImages = [
    ...(heroImageUrl ? [heroImageUrl] : []),
    ...(galleryImageUrls ?? []).filter((url) => url && url !== heroImageUrl),
  ];

  const [activeIndex, setActiveIndex] = useState(0);

  if (allImages.length === 0) {
    return (
      <div className="mb-8 flex h-64 w-full items-center justify-center rounded-2xl border border-line bg-surface-sunken text-sm text-muted">
        تصویری برای این محصول ثبت نشده است
      </div>
    );
  }

  const currentImage = allImages[activeIndex] ?? allImages[0];

  return (
    <div className="mb-8">
      {/* Main Large Image */}
      <div className="group relative overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)] transition-all">
        <div className="relative flex aspect-16/10 sm:aspect-16/9 w-full items-center justify-center p-4">
          <img
            src={currentImage}
            alt={`${title} - تصویر ${activeIndex + 1}`}
            className="max-h-96 w-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        </div>
        {allImages.length > 1 && (
          <div className="absolute bottom-3 end-3 rounded-full bg-surface/85 px-3 py-1 text-xs font-medium text-ink backdrop-blur-xs shadow-xs border border-line">
            تصویر {activeIndex + 1} از {allImages.length}
          </div>
        )}
      </div>

      {/* Thumbnails Row (if more than 1 image) */}
      {allImages.length > 1 && (
        <div className="mt-3 flex items-center gap-3 overflow-x-auto pb-2">
          {allImages.map((imgUrl, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={imgUrl + idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`btn-press relative flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-surface p-1 transition-all ${
                  isSelected
                    ? "border-brand ring-2 ring-brand/40 shadow-xs"
                    : "border-line opacity-70 hover:opacity-100 hover:border-brand/50"
                }`}
                aria-label={`نمایش تصویر ${idx + 1}`}
              >
                <img
                  src={imgUrl}
                  alt={`پیش‌نمایش ${idx + 1}`}
                  className="h-full w-full object-contain"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
