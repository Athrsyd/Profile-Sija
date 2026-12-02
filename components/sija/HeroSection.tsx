"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ChevronRight } from "lucide-react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function HeroSection() {
  const sectionRef = useRef<HTMLElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: {
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
      });

      tl.from("[data-hero-dots]", {
        opacity: 0,
        duration: 0.6,
      })
        .from(
          "[data-hero-badge]",
          {
            y: -16,
            opacity: 0,
            scale: 0.94,
            duration: 0.45,
          },
          0.05
        )
        .from(
          "[data-hero-line]",
          {
            y: 28,
            opacity: 0,
            duration: 0.55,
            stagger: 0.12,
          },
          0.18
        )
        .from(
          "[data-hero-desc]",
          {
            y: 18,
            opacity: 0,
            duration: 0.5,
          },
          0.38
        )
        .from(
          "[data-hero-cta]",
          {
            y: 16,
            opacity: 0,
            scale: 0.96,
            duration: 0.45,
            stagger: 0.1,
          },
          0.5
        );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="hero"
      aria-labelledby="hero-heading"
      className="min-h-dvh flex justify-center items-center relative overflow-hidden bg-surface-white px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8 lg:py-28 xl:py-32"
    >
      {/* Subtle Vector Dot Grid Background */}
      <svg
        data-hero-dots
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <pattern
            id="sija-hero-dot-grid"
            width="25"
            height="25"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="4" cy="4" r="1" fill="#051329" fillOpacity="0.3" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sija-hero-dot-grid)" />
      </svg>

      <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center">
        {/* Eyebrow Pill */}
        <p
          data-hero-badge
          className="inline-flex items-center justify-center rounded-full bg-ink-navy px-4 py-1.5 text-xs font-bold tracking-wide text-surface-white sm:px-5 sm:py-2 sm:text-sm"
        >
          Program Sekolah 4 Tahun • SMKN 26 Jakarta
        </p>

        {/* Hero Headline */}
        <h1
          id="hero-heading"
          className="mt-6 text-[1.7rem] font-black italic uppercase leading-[1.08] tracking-tight sm:mt-7 sm:text-5xl md:text-6xl lg:text-[4rem] xl:text-[4.5rem]"
        >
          <span data-hero-line className="block text-ink-navy">
            SISTEM INFORMASI,
          </span>
          <span data-hero-line className="mt-1 block text-brand-orange">
            JARINGAN &amp; APLIKASI
          </span>
        </h1>

        {/* Subtitle */}
        <p
          data-hero-desc
          className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-text-muted sm:mt-6 sm:text-base md:text-lg"
        >
          Selamat datang di halaman resmi Jurusan SIJA SMKN 26 Jakarta.
          Membekali siswa dengan kompetensi rekayasa perangkat lunak, jaringan,
          dan komputasi awan berstandar industri.
        </p>

        {/* CTA Actions */}
        <div className="mt-7 flex w-full max-w-xs flex-col items-stretch justify-center gap-3 sm:mt-9 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
          <a
            data-hero-cta
            href="#kompetensi"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-cta-blue px-7 py-3.5 text-sm font-bold text-surface-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_#051329] active:translate-y-0 active:shadow-none brutal-focus sm:text-base"
          >
            <span>Pelajari Jurusan</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>

          <a
            data-hero-cta
            href="#dokumentasi"
            className="inline-flex items-center justify-center rounded-2xl border-[1.5px] border-ink-navy bg-surface-white px-7 py-3.5 text-sm font-bold text-ink-navy transition-all duration-150 hover:-translate-y-0.5 hover:bg-surface-ice hover:shadow-[3px_3px_0_0_#051329] active:translate-y-0 active:shadow-none brutal-focus sm:text-base"
          >
            Lihat Dokumentasi
          </a>
        </div>
      </div>
    </section>
  );
}
