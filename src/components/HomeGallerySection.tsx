"use client";

import { useState } from "react";
import type { HomeGallery } from "../db/schema/index";

interface HomeGallerySectionProps {
  items: HomeGallery[];
}

export function HomeGallerySection({ items }: HomeGallerySectionProps) {
  const [activeItem, setActiveItem] = useState<HomeGallery | null>(null);

  if (!items || items.length === 0) {
    return null;
  }

  return (
    <section className="border-t border-stone-200 bg-stone-50 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-10 text-center">
          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            مستندات ویدیویی و تصویری
          </span>
          <h2 className="mt-3 text-2xl font-black text-stone-900 sm:text-3xl">
            روایت شالیزار و فرآیند اصیل شالیکوبی
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-stone-600">
            نگاهی شفاف به مزارع، برداشت سنتی، خشک‌کن‌های استاندارد و الک دانه‌ها در شالیکوبی‌های «از دست»
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const isVideo = item.mediaType === "video";
            const thumb = item.thumbnailUrl || (isVideo ? null : item.mediaUrl);

            return (
              <div
                key={item.id}
                onClick={() => setActiveItem(item)}
                className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md cursor-pointer"
              >
                {/* Media Container with Controlled 16:9 Aspect Ratio */}
                <div className="relative aspect-video w-full overflow-hidden bg-stone-900">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.titleFa}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-stone-800 text-stone-300">
                      <span className="text-4xl">🎬</span>
                    </div>
                  )}

                  {isVideo && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition group-hover:bg-black/20">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition group-hover:scale-110">
                        <svg className="h-6 w-6 fill-current pr-0.5" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </div>
                    </div>
                  )}

                  <span className="absolute bottom-2 right-2 rounded bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                    {isVideo ? "ویدیو" : "تصویر"}
                  </span>
                </div>

                {/* Details */}
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-base font-bold text-stone-900 group-hover:text-emerald-800 transition">
                    {item.titleFa}
                  </h3>
                  {item.descriptionFa && (
                    <p className="mt-2 text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {item.descriptionFa}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Lightbox */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl w-full overflow-hidden rounded-2xl bg-black p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActiveItem(null)}
              className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition"
              aria-label="بستن"
            >
              ✕
            </button>

            <div className="flex flex-col items-center justify-center">
              {activeItem.mediaType === "video" ? (
                <video
                  src={activeItem.mediaUrl}
                  controls
                  autoPlay
                  className="max-h-[75vh] w-full rounded-xl object-contain"
                />
              ) : (
                <img
                  src={activeItem.mediaUrl}
                  alt={activeItem.titleFa}
                  className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain"
                />
              )}

              <div className="mt-4 w-full px-2 text-right">
                <h4 className="text-base font-bold text-white">{activeItem.titleFa}</h4>
                {activeItem.descriptionFa && (
                  <p className="mt-1 text-xs text-stone-300 leading-relaxed">
                    {activeItem.descriptionFa}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
