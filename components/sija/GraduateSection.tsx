"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ArrowDown,
  ArrowRight,
  Briefcase,
  GraduationCap,
  Lightbulb,
  Rocket,
} from "lucide-react";
import { graduatePaths } from "@/data/sija";
import type { GraduatePath } from "@/types/sija";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const SUBTITLE_LABELS: Record<string, string> = {
  bekerja: "Profesi Industri IT",
  melanjutkan: "Jurusan Kuliah Relevan",
  wirausaha: "Peluang Usaha Digital",
};

interface Point {
  x: number;
  y: number;
  r?: number;
}

interface SvgGeometry {
  pathId: string;
  mode: "desktop" | "tablet" | "mobile";
  width: number;
  height: number;
  dashed: string[];
  trunk: string[];
  staticDots: Point[];
  activePaths: { d: string; delay: number; duration: number }[];
  activeDots: (Point & { delay: number })[];
}

function renderReadyIcon(iconName: string) {
  switch (iconName) {
    case "briefcase":
      return <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />;
    case "graduation-cap":
      return <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />;
    case "rocket":
      return <Rocket className="h-3.5 w-3.5" aria-hidden="true" />;
    default:
      return null;
  }
}

export default function GraduateSection() {
  const [activeId, setActiveId] = useState<string>(
    graduatePaths[0]?.id ?? "bekerja"
  );
  const [svg, setSvg] = useState<SvgGeometry | null>(null);

  const diagramRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const branchRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndex = Math.max(
    0,
    graduatePaths.findIndex((p) => p.id === activeId)
  );
  const activePath = graduatePaths[activeIndex] ?? graduatePaths[0];
  const activePathId = activePath?.id ?? "";

  const measureGeometry = useCallback(() => {
    const container = diagramRef.current;
    const rootEl = rootRef.current;
    const detailEl = detailRef.current;
    if (!container || !rootEl || !detailEl || !activePathId) return;

    const boxes = graduatePaths.map((_, i) =>
      branchRefs.current[i]?.getBoundingClientRect()
    );
    if (boxes.some((b) => !b)) return;

    const cRect = container.getBoundingClientRect();
    const rRect = rootEl.getBoundingClientRect();
    const dRect = detailEl.getBoundingClientRect();
    const rel = (rect: DOMRect) => ({
      left: rect.left - cRect.left,
      right: rect.right - cRect.left,
      top: rect.top - cRect.top,
      bottom: rect.bottom - cRect.top,
      cx: rect.left + rect.width / 2 - cRect.left,
      cy: rect.top + rect.height / 2 - cRect.top,
    });

    const r = rel(rRect);
    const d = rel(dRect);
    const b = boxes.map((box) => rel(box!));
    const width = cRect.width;
    const height = cRect.height;

    if (window.innerWidth >= 1024) {
      const midX = (r.right + b[0].left) / 2;
      const target = b[activeIndex];
      setSvg({
        pathId: activePathId,
        mode: "desktop",
        width,
        height,
        dashed: [
          `M ${midX} ${b[0].cy} L ${midX} ${b[b.length - 1].cy}`,
          ...b.map((item) => `M ${midX} ${item.cy} L ${item.left} ${item.cy}`),
        ],
        trunk: [`M ${r.right} ${r.cy} L ${midX} ${r.cy}`],
        staticDots: [
          { x: r.right, y: r.cy, r: 4.5 },
          { x: midX, y: r.cy, r: 3.5 },
        ],
        activePaths: [
          {
            d: `M ${midX} ${r.cy} L ${midX} ${target.cy} L ${target.left} ${target.cy}`,
            delay: 0,
            duration: 1,
          },
        ],
        activeDots: [{ x: target.left, y: target.cy, r: 4.5, delay: 0.28 }],
      });
      return;
    }

    if (window.innerWidth >= 640) {
      const midY = (r.bottom + b[0].top) / 2;
      const target = b[activeIndex];
      setSvg({
        pathId: activePathId,
        mode: "tablet",
        width,
        height,
        dashed: [
          `M ${b[0].cx} ${midY} L ${b[b.length - 1].cx} ${midY}`,
          ...b.map((item) => `M ${item.cx} ${midY} L ${item.cx} ${item.top}`),
        ],
        trunk: [`M ${r.cx} ${r.bottom} L ${r.cx} ${midY}`],
        staticDots: [
          { x: r.cx, y: r.bottom, r: 4.5 },
          { x: r.cx, y: midY, r: 3.5 },
        ],
        activePaths: [
          {
            d: `M ${r.cx} ${midY} L ${target.cx} ${midY} L ${target.cx} ${target.top}`,
            delay: 0,
            duration: 0.7,
          },
          {
            d: `M ${target.cx} ${target.bottom} L ${target.cx} ${d.top}`,
            delay: 0.16,
            duration: 0.6,
          },
        ],
        activeDots: [
          { x: target.cx, y: target.top, r: 4.5, delay: 0.24 },
          { x: target.cx, y: target.bottom, r: 4.5, delay: 0.16 },
          { x: target.cx, y: d.top, r: 4.5, delay: 0.32 },
        ],
      });
      return;
    }

    const spineX = b[0].left / 2;
    const target = b[activeIndex];
    setSvg({
      pathId: activePathId,
      mode: "mobile",
      width,
      height,
      dashed: [
        `M ${spineX} ${r.bottom} L ${spineX} ${b[b.length - 1].cy}`,
        ...b.map((item) => `M ${spineX} ${item.cy} L ${item.left} ${item.cy}`),
      ],
      trunk: [],
      staticDots: [{ x: spineX, y: r.bottom, r: 4.5 }],
      activePaths: [
        {
          d: `M ${spineX} ${r.bottom} L ${spineX} ${target.cy} L ${target.left} ${target.cy}`,
          delay: 0,
          duration: 0.7,
        },
      ],
      activeDots: [{ x: target.left, y: target.cy, r: 4.5, delay: 0.28 }],
    });
  }, [activeIndex, activePathId]);

  useIsomorphicLayoutEffect(() => {
    measureGeometry();

    const observer = new ResizeObserver(measureGeometry);
    if (diagramRef.current) observer.observe(diagramRef.current);
    window.addEventListener("resize", measureGeometry);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureGeometry);
    };
  }, [measureGeometry]);

  const readyPathId = svg?.pathId === activePathId ? svg.pathId : null;
  const readyMode = svg?.mode ?? null;

  useIsomorphicLayoutEffect(() => {
    const container = diagramRef.current;
    if (!container || !readyPathId || !readyMode) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();

      container
        .querySelectorAll<SVGPathElement>("[data-conn-path]")
        .forEach((pathEl) => {
          const len = pathEl.getTotalLength();
          if (len <= 0) return;

          const delay = Number(pathEl.dataset.delay ?? 0);
          const duration = Number(pathEl.dataset.duration ?? 0.44);

          gsap.set(pathEl, { strokeDasharray: len, strokeDashoffset: len });
          tl.to(
            pathEl,
            {
              strokeDashoffset: 0,
              duration,
              ease: "power3.out",
              clearProps: "strokeDasharray,strokeDashoffset",
            },
            delay
          );
        });

      container
        .querySelectorAll<SVGCircleElement>("[data-conn-dot]")
        .forEach((dotEl) => {
          const delay = Number(dotEl.dataset.delay ?? 0.26);
          const radius = Number(dotEl.dataset.radius ?? 4.5);
          tl.fromTo(
            dotEl,
            { opacity: 0, attr: { r: 0 } },
            {
              opacity: 1,
              attr: { r: radius },
              duration: 0.28,
              ease: "back.out(2)",
              clearProps: "opacity",
            },
            delay
          );
        });

      if (detailRef.current) {
        tl.fromTo(
          detailRef.current,
          { opacity: 0, filter: "blur(12px)", scale: 0.98, x:-25 },
          {
            opacity: 1,
            filter: "blur(0px)",
              x: 0,
            scale: 1,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "all",
          },
          0
        );
      }
    }, container);

    return () => ctx.revert();
  }, [readyPathId, readyMode]);

  if (!activePath) return null;

  const getCode = (path: GraduatePath) => path.name.charAt(0).toUpperCase();
  const activeCode = getCode(activePath);

  return (
    <section
      id="prospek"
      className="bg-surface-white px-3 py-6 text-ink-navy sm:px-6 sm:py-8 lg:py-8"
    >
      <div className="mx-auto w-full max-w-7xl surface-ice-container px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-9">
        {/* Section Heading */}
        <div className="flex max-w-3xl flex-col items-start gap-2 text-left">
          <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-ink-navy sm:text-3xl lg:text-[32px]">
            PROSPEK <span className="text-brand-orange">LULUSAN (BMW)</span>
          </h2>
          <div aria-hidden="true" className="flex items-center gap-1.5">
            <span className="h-1 w-10 rounded-full bg-ink-navy" />
            <span className="h-1 w-2.5 rounded-full bg-brand-orange" />
          </div>
          <p className="text-sm leading-relaxed text-text-muted sm:text-base">
            Pilih salah satu jalur di bawah untuk melihat pilihan karier, studi
            lanjut, dan peluang usaha lulusan SIJA.
          </p>
        </div>

        {/* Diagram + Detail Grid */}
        <div
          ref={diagramRef}
          className="relative mt-6 flex flex-col gap-3 sm:gap-8 lg:grid lg:grid-cols-[minmax(0,5.5fr)_minmax(0,6.5fr)] lg:items-center lg:gap-8"
        >
          {/* Unified Responsive SVG Connector Overlay */}
          {svg && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
              viewBox={`0 0 ${svg.width} ${svg.height}`}
            >
              {svg.dashed.map((d, i) => (
                <path
                  key={`dashed-${svg.mode}-${i}`}
                  d={d}
                  fill="none"
                  stroke="#051329"
                  strokeOpacity={0.25}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                />
              ))}

              {svg.trunk.map((d, i) => (
                <path
                  key={`trunk-${svg.mode}-${i}`}
                  d={d}
                  fill="none"
                  stroke="#FF542E"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              ))}

              {svg.staticDots.map((dot, i) => (
                <circle
                  key={`sdot-${svg.mode}-${i}`}
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.r ?? 4}
                  fill="#FF542E"
                />
              ))}

              {svg.activePaths.map((p, i) => (
                <path
                  key={`active-${svg.pathId}-${svg.mode}-${i}`}
                  data-conn-path
                  data-delay={p.delay}
                  data-duration={p.duration}
                  d={p.d}
                  fill="none"
                  stroke="#FF542E"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {svg.activeDots.map((dot, i) => (
                <circle
                  key={`adot-${svg.pathId}-${svg.mode}-${i}`}
                  data-conn-dot
                  data-delay={dot.delay}
                  data-radius={dot.r ?? 4.5}
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.r ?? 4.5}
                  fill="#FF542E"
                />
              ))}
            </svg>
          )}

          {/* Node Tree */}
          <div className="flex flex-col gap-4 sm:gap-8 lg:flex-row lg:items-center lg:gap-11">
            {/* Root Node */}
            <div
              ref={rootRef}
              className="relative z-10 flex w-full shrink-0 flex-col items-center rounded-2xl bg-ink-navy px-5 py-3.5 text-center text-surface-white brutal-border brutal-shadow-sm sm:mx-auto sm:w-auto sm:min-w-45 lg:mx-0 lg:min-w-0 lg:px-4"
            >
              <span
                aria-hidden="true"
                className="mb-1.5 h-2.5 w-2.5 rounded-full bg-brand-orange"
              />
              <span className="text-xs font-extrabold uppercase tracking-wider sm:text-sm">
                LULUSAN SIJA
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-surface-ice">
                Program 4 Tahun
              </span>
            </div>

            {/* Branch Cards */}
            <div
              role="tablist"
              aria-label="Jalur Prospek Lulusan SIJA"
              className="relative z-10 flex flex-1 flex-col gap-3 pl-7 sm:grid sm:grid-cols-3 sm:pl-0 lg:flex lg:flex-col"
            >
              {graduatePaths.map((path, index) => {
                const isActive = path.id === activePath.id;
                const subtitle = `${path.data.data.length} ${SUBTITLE_LABELS[path.id] ?? "Pilihan"}`;

                return (
                  <button
                    key={path.id}
                    ref={(el) => {
                      branchRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveId(path.id)}
                    className={[
                      "group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left brutal-border brutal-interactive brutal-focus sm:flex-col sm:justify-center sm:py-4 sm:text-center lg:flex-row lg:justify-between lg:px-4 lg:py-3 lg:text-left",
                      isActive
                        ? "bg-brand-orange text-surface-white brutal-shadow-md"
                        : "bg-surface-white text-ink-navy brutal-shadow-sm hover:bg-brand-peach",
                    ].join(" ")}
                  >
                    <div className="flex items-center gap-3 sm:flex-col sm:gap-2 lg:flex-row lg:gap-3">
                      <span
                        className={[
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                          isActive
                            ? "bg-surface-white text-brand-orange"
                            : "bg-ink-navy text-surface-white",
                        ].join(" ")}
                      >
                        {getCode(path)}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold uppercase tracking-wide">
                          {path.name}
                        </p>
                        <p
                          className={[
                            "text-xs font-medium",
                            isActive
                              ? "text-surface-white/90"
                              : "text-text-muted",
                          ].join(" ")}
                        >
                          {subtitle}
                        </p>
                      </div>
                    </div>

                    {isActive && (
                      <>
                        <ArrowDown
                          className="h-4 w-4 shrink-0 text-surface-white sm:hidden"
                          aria-hidden="true"
                        />
                        <ArrowRight
                          className="hidden h-4 w-4 shrink-0 text-surface-white transition-transform group-hover:translate-x-0.5 lg:block"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Divider Indicator (< sm) */}
          <div className="flex items-center justify-center gap-1.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-ink-navy/75 sm:hidden">
            <ArrowDown
              className="h-3.5 w-3.5 text-brand-orange"
              aria-hidden="true"
            />
            <span>Detail {activePath.name}</span>
          </div>

          {/* Detail Panel */}
          <div
            ref={detailRef}
            role="tabpanel"
            aria-label={activePath.data.title}
            className="relative z-10 flex flex-col rounded-3xl bg-surface-white p-5 brutal-border brutal-shadow-lg sm:p-6 lg:min-h-[424px]"
          >
            <div className="flex flex-col items-start gap-2 border-b border-ink-navy/15 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="inline-flex items-center rounded-full bg-ink-navy px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-surface-white">
{activeCode} / {activePath.name.toUpperCase()}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-orange">
                {/* <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-brand-orange"
                /> */}
                {renderReadyIcon(activePath.data.iconReadyFor)}
                <span>{activePath.data.readyFor}</span>
              </span>
            </div>

            <div className="mt-3.5">
              <h3 className="text-lg font-extrabold tracking-tight text-ink-navy sm:text-xl">
                {activePath.data.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                {activePath.data.description}
              </p>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              {activePath.data.data.map((item) => (
                <a
                  key={item.id}
                  href={item.searchText}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Cari info tentang ${item.name} di Google`}
                  className="inline-flex items-center rounded-full overflow-hidden group shrink-0  border-[1.5px] border-brand-orange bg-surface-white px-3 py-1 text-xs font-semibold text-ink-navy transition-colors hover:bg-brand-orange hover:text-surface-white brutal-focus sm:text-[13px]"
                >
                  {item.name} 
                  <ArrowRight className="h-4 w-4 opacity-0 -rotate-0 -translate-x-10 transition-all group-hover:translate-x-1 group-hover:block group-hover:opacity-100"/>
                </a>
              ))}
            </div>

            <div className="mt-auto pt-4">
              <div className="flex items-start gap-2 rounded-xl border border-ink-navy/15 bg-placeholder px-3.5 py-2.5 text-xs leading-relaxed text-text-muted">
                <Lightbulb
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange"
                  aria-hidden="true"
                />
                <p>
                  Klik salah satu pilihan di atas untuk mencari tahu informasi
                  selengkapnya.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
