"use client";
import { useCallback, useState, useSyncExternalStore } from "react";
import Image, { type StaticImageData } from "next/image";
import { ArrowUpRight, Image as ImageIcon } from "lucide-react";
import Lightbox, { type LightboxItem } from "@/components/ui/Lightbox";
import { practiceGallery } from "@/data/sija";
import type { PracticeGalleryItem } from "@/types/sija";

const DEFAULT_RATIO = 4 / 3;

function isValidImageSrc(
  src: PracticeGalleryItem["src"]
): src is string | StaticImageData {
  if (!src) return false;
  if (typeof src !== "string") return true;
  return (
    src.startsWith("/") ||
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("data:") ||
    src.startsWith("blob:")
  );
}

function getEffectiveRatio(
  item: PracticeGalleryItem,
  detectedRatio?: number
) {
  if (detectedRatio) return detectedRatio;
  if (item.src && typeof item.src !== "string" && item.src.width && item.src.height) {
    return item.src.width / item.src.height;
  }
  return item.ratio ?? DEFAULT_RATIO;
}

function subscribeResize(onStoreChange: () => void) {
  window.addEventListener("resize", onStoreChange);
  return () => window.removeEventListener("resize", onStoreChange);
}

function getColumnCountSnapshot() {
  if (window.innerWidth >= 1024) return 3;
  if (window.innerWidth >= 640) return 2;
  return 1;
}

function getRatioLabel(ratio: number) {
  if (ratio < 0.9) return "Portrait (3:4)";
  if (ratio <= 1.1) return "Square (1:1)";
  if (ratio >= 1.6) return "Wide (16:9)";
  return "Landscape (4:3)";
}

export default function PracticeGallery() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [detectedRatios, setDetectedRatios] = useState<Record<number, number>>(
    {}
  );

  const columnCount = useSyncExternalStore(
    subscribeResize,
    getColumnCountSnapshot,
    () => 3
  );

  const handleImageLoad = useCallback(
    (index: number, naturalWidth: number, naturalHeight: number) => {
      if (!naturalWidth || !naturalHeight) return;
      const nextRatio = naturalWidth / naturalHeight;
      setDetectedRatios((prev) => {
        if (
          prev[index] !== undefined &&
          Math.abs(prev[index] - nextRatio) < 0.01
        ) {
          return prev;
        }
        return { ...prev, [index]: nextRatio };
      });
    },
    []
  );

  // Distribusi dinamis ke kolom terpendek berdasarkan rasio (width / height)
  const columns = Array.from({ length: columnCount }, () => [] as number[]);
  const columnHeights = Array.from({ length: columnCount }, () => 0);

  practiceGallery.forEach((item, index) => {
    const effectiveRatio = getEffectiveRatio(item, detectedRatios[index]);
    let shortestCol = 0;
    for (let col = 1; col < columnCount; col += 1) {
      if (columnHeights[col] < columnHeights[shortestCol]) {
        shortestCol = col;
      }
    }
    columns[shortestCol].push(index);
    columnHeights[shortestCol] += 1 / effectiveRatio;
  });

  const lightboxItems: LightboxItem[] = practiceGallery.map((item, index) => {
    const effectiveRatio = getEffectiveRatio(item, detectedRatios[index]);
    return {
      src: isValidImageSrc(item.src) ? item.src : null,
      alt: item.title,
      title: item.title,
      caption: item.caption,
      category: item.category,
      ratio: effectiveRatio,
      placeholderLabel: `Foto ${getRatioLabel(effectiveRatio)} — ${item.title}`,
    };
  });

  return (
    <section
      id="dokumentasi"
      aria-labelledby="dokumentasi-heading"
      className="bg-surface-white px-5 py-12 text-ink-navy sm:px-8 sm:py-16 lg:px-10 lg:py-20"
    >
      <div className="mx-auto w-full max-w-6xl">
        {/* Section Header */}
        <div className="flex max-w-3xl flex-col items-start gap-2.5 text-left">
          <h2
            id="dokumentasi-heading"
            className="text-2xl font-extrabold uppercase leading-tight tracking-tight text-ink-navy sm:text-3xl lg:text-4xl"
          >
            DOKUMENTASI <span className="text-brand-orange">PRAKTIK</span>
          </h2>

          <div
            aria-hidden="true"
            className="h-1 w-12 rounded-full bg-ink-navy"
          />

          <p className="text-sm leading-relaxed text-text-muted sm:text-base">
            Potret aktivitas laboratorium, konfigurasi jaringan, dan
            pengembangan proyek siswa SIJA.
          </p>
        </div>

        {/* Dynamic Ratio-Based Masonry Gallery */}
        <div
          className={[
            "mt-8 grid items-start gap-4 sm:gap-5",
            columnCount === 3
              ? "grid-cols-3"
              : columnCount === 2
                ? "grid-cols-2"
                : "grid-cols-1",
          ].join(" ")}
        >
          {columns.map((itemIndices, colIndex) => (
            <div key={`col-${colIndex}`} className="flex flex-col gap-4 sm:gap-5">
              {itemIndices.map((index) => {
                const item = practiceGallery[index];
                const effectiveRatio = getEffectiveRatio(
                  item,
                  detectedRatios[index]
                );
                const validSrc = isValidImageSrc(item.src) ? item.src : null;
                const placeholderText = `Foto ${getRatioLabel(effectiveRatio)} — ${item.title}`;

                return (
                  <button
                    key={`${index}-${item.title}`}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={`Perbesar dokumentasi: ${item.title}`}
                    style={{ aspectRatio: String(effectiveRatio) }}
                    className="group relative flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-ink-navy bg-placeholder text-center shadow-[4px_4px_0_0_#051329] transition-all duration-200 ease-out hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_0_#FF542E] focus-visible:-translate-x-0.5 focus-visible:-translate-y-0.5 focus-visible:shadow-[5px_5px_0_0_#FF542E] brutal-focus"
                  >
                    {item.category && (
                      <span className="absolute left-3.5 top-3.5 z-10 rounded-full border-[1.5px] border-ink-navy bg-surface-white px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-navy shadow-[2px_2px_0_0_#051329] sm:text-[11px]">
                        {item.category}
                      </span>
                    )}

                    {validSrc ? (
                      <Image
                        src={validSrc}
                        alt={item.title}
                        fill
                        unoptimized={
                          typeof validSrc === "string" &&
                          /^https?:\/\//i.test(validSrc)
                        }
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        onLoad={(event) =>
                          handleImageLoad(
                            index,
                            event.currentTarget.naturalWidth,
                            event.currentTarget.naturalHeight
                          )
                        }
                        className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-6 transition-transform duration-200 ease-out group-hover:-translate-y-3 group-focus-visible:-translate-y-3">
                        <ImageIcon
                          className="h-7 w-7 text-text-muted/60 transition-colors duration-200 group-hover:text-ink-navy/75"
                          aria-hidden="true"
                        />
                        <p className="max-w-[26ch] text-xs font-medium leading-relaxed text-text-muted sm:text-[13px]">
                          {placeholderText}
                        </p>
                      </div>
                    )}

                    {/* Interactive Hover Caption Bar */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex translate-y-full items-center justify-between bg-ink-navy px-4 py-3 text-surface-white opacity-0 transition-all duration-200 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                    >
                      <span className="text-xs font-bold tracking-wide">
                        Klik untuk memperbesar
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <Lightbox
        items={lightboxItems}
        activeIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </section>
  );
}
