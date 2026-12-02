"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";

export interface LightboxItem {
  src?: string | StaticImageData | null;
  alt: string;
  title?: string;
  caption?: string;
  category?: string;
  ratio?: number;
  placeholderLabel?: string;
}

export interface LightboxProps {
  items: LightboxItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex?: (index: number) => void;
}

const DEFAULT_LIGHTBOX_RATIO = 4 / 3;

export function Lightbox({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}: LightboxProps) {
  const [naturalRatios, setNaturalRatios] = useState<Record<string, number>>(
    {},
  );

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;

  const hasMultiple = items.length > 1 && Boolean(onChangeIndex);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (!hasMultiple || !onChangeIndex) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onChangeIndex((activeIndex + 1) % items.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, hasMultiple, isOpen, items.length, onChangeIndex, onClose]);

  if (!isOpen || activeIndex === null) return null;

  const currentItem = items[activeIndex];
  const resolvedSrc =
    typeof currentItem.src === "string"
      ? currentItem.src
      : (currentItem.src?.src ?? null);
  const staticRatio =
    currentItem.src &&
    typeof currentItem.src !== "string" &&
    currentItem.src.width &&
    currentItem.src.height
      ? currentItem.src.width / currentItem.src.height
      : undefined;
  const activeRatio =
    (resolvedSrc ? naturalRatios[resolvedSrc] : undefined) ??
    staticRatio ??
    currentItem.ratio ??
    DEFAULT_LIGHTBOX_RATIO;

  const handlePrev = () => {
    if (!onChangeIndex) return;
    onChangeIndex((activeIndex - 1 + items.length) % items.length);
  };
  const handleNext = () => {
    if (!onChangeIndex) return;
    onChangeIndex((activeIndex + 1) % items.length);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.title ?? currentItem.alt}
      className="fixed overflow-hidden inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-navy/75 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-w-[90vw] flex-col items-center gap-3.5 overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Minimalist Top Bar */}
        <div className="flex w-full items-center justify-between gap-3 overflow-hidden">
          <div className="flex items-center gap-2.5">
            {items.length > 1 && (
              <span className="font-mono text-xs font-semibold tracking-wider text-surface-ice/80">
                {String(activeIndex + 1).padStart(2, "0")} /{" "}
                {String(items.length).padStart(2, "0")}
              </span>
            )}
            {currentItem.category && (
              <span className="rounded-full bg-brand-orange px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-surface-white">
                {currentItem.category}
              </span>
            )}
          </div>

          {/* <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl brutal-border-thin bg-surface-white text-ink-navy brutal-shadow-xs brutal-interactive brutal-focus"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button> */}
        </div>

        {/* Media Stage Fitted to Actual Aspect Ratio */}
        <div className="flex items-center gap-3 sm:gap-5">
          {hasMultiple && (
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Foto sebelumnya"
              className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl brutal-border-thin bg-surface-white text-ink-navy brutal-shadow-xs brutal-interactive brutal-focus sm:flex"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div
            style={{
              aspectRatio: String(activeRatio),
              width: `min(86vw, calc(72.4vh * ${activeRatio}))`,
              maxWidth: "860px",
            }}
            className="relative flex items-center justify-center
             overflow-hidden rounded-2xl brutal-border bg-placeholder shadow-[5px_5px_0_0_#FF542E]"
          >
            {currentItem.src && resolvedSrc ? (
              <a
                href={resolvedSrc}
                target="_blank"
                rel="noopener noreferrer"
                className="relative block h-full w-full"
              >
                <Image
                  src={currentItem.src}
                  alt={currentItem.alt}
                  fill
                  unoptimized={/^https?:\/\//i.test(resolvedSrc)}
                  sizes="(min-width: 1024px) 860px, 86vw"
                  onLoad={(event) => {
                    const { naturalWidth, naturalHeight } = event.currentTarget;
                    if (!resolvedSrc || !naturalWidth || !naturalHeight) return;
                    const ratio = naturalWidth / naturalHeight;
                    setNaturalRatios((prev) =>
                      prev[resolvedSrc] &&
                      Math.abs(prev[resolvedSrc] - ratio) < 0.01
                        ? prev
                        : { ...prev, [resolvedSrc]: ratio },
                    );
                  }}
                  className="cursor-pointer object-cover"
                />
              </a>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2.5 px-6 text-center">
                <ImageIcon
                  className="h-9 w-9 text-text-muted/60"
                  aria-hidden="true"
                />
                <p className="max-w-[28ch] text-xs font-semibold leading-relaxed text-text-muted sm:text-sm">
                  {currentItem.placeholderLabel ??
                    currentItem.title ??
                    currentItem.alt}
                </p>
              </div>
            )}
          </div>

          {hasMultiple && (
            <button
              type="button"
              onClick={handleNext}
              aria-label="Foto berikutnya"
              className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl brutal-border-thin bg-surface-white text-ink-navy brutal-shadow-xs brutal-interactive brutal-focus sm:flex"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Minimalist Caption */}
        {(currentItem.title || currentItem.caption) && (
          <div className="max-w-xl text-center">
            {currentItem.title && (
              <p className="text-sm font-bold text-surface-white sm:text-base">
                {currentItem.title}
              </p>
            )}
            {currentItem.caption && (
              <p className="mt-1 text-xs leading-relaxed text-surface-ice/80 sm:text-sm">
                {currentItem.caption}
              </p>
            )}
          </div>
        )}

        {/* Mobile Prev/Next */}
        {hasMultiple && (
          <div className="flex items-center gap-3 sm:hidden">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Foto sebelumnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl brutal-border-thin bg-surface-white text-ink-navy brutal-shadow-xs brutal-focus"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Foto berikutnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl brutal-border-thin bg-surface-white text-ink-navy brutal-shadow-xs brutal-focus"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Lightbox;
