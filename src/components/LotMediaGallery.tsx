"use client";

import { useState } from "react";
import Image from "next/image";
import type { LotMedia } from "../db/schema/index";

interface LotMediaGalleryProps {
  media: LotMedia[];
  lotCode: string;
}

export function LotMediaGallery({ media, lotCode }: LotMediaGalleryProps) {
  const [activeItem, setActiveItem] = useState<LotMedia | null>(null);

  if (!media || media.length === 0) {
    return null;
  }

  return (
    <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between border-b border-stone-100 pb-3">
        <div>
          <h3 className="text-lg font-bold text-stone-900">
            مستندات تصویری و ویدیویی محموله {lotCode}
          </h3>
          <p className="mt-1 text-xs text-stone-500">
            تصاویر و فیلم‌های واقعی ثبت‌شده از مزرعه، آزمون آزمایشگاه، تبدیل شالیکوبی و بسته‌بندی
          </p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          {media.length} رسانه مستند
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {media.map((item, index) => {
          const isVideo = item.mediaType === "video";
          const displayThumb = item.thumbnailUrl || (isVideo ? null : item.url);

          return (
            <div
              key={item.id || index}
              onClick={() => setActiveItem(item)}
              className="group relative cursor-pointer overflow-hidden rounded-xl border border-stone-200 bg-stone-900 shadow-sm transition hover:scale-[1.02] hover:shadow-md"
            >
              {/* Aspect Ratio Box with Controlled Dimensions */}
              <div className="relative aspect-square w-full overflow-hidden bg-stone-100">
                {displayThumb ? (
                  <img
                    src={displayThumb}
                    alt={item.titleFa || `مستندات محموله ${lotCode}`}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-stone-800 text-stone-400">
                    <span className="text-3xl">🎥</span>
                  </div>
                )}

                {/* Badge if Video */}
                {isVideo && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition group-hover:bg-black/20">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600/90 text-white shadow-lg backdrop-blur-sm transition group-hover:scale-110">
                      <svg className="h-5 w-5 fill-current pr-0.5" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                  </div>
                )}
              </div>

              {/* Title Overlay */}
              {item.titleFa && (
                <div className="p-2 text-center text-xs font-medium text-stone-800 line-clamp-1 bg-white">
                  {item.titleFa}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Lightbox / Video Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl w-full overflow-hidden rounded-2xl bg-black p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              onClick={() => setActiveItem(null)}
              className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition"
              aria-label="بستن"
            >
              ✕
            </button>

            {/* Media Display */}
            <div className="flex flex-col items-center justify-center">
              {activeItem.mediaType === "video" ? (
                <video
                  src={activeItem.url}
                  controls
                  autoPlay
                  className="max-h-[75vh] w-full rounded-xl object-contain"
                />
              ) : (
                <img
                  src={activeItem.url}
                  alt={activeItem.titleFa || "مستند محموله"}
                  className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain"
                />
              )}

              {activeItem.titleFa && (
                <div className="mt-3 text-center text-sm font-semibold text-white">
                  {activeItem.titleFa}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
