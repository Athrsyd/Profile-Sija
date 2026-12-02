"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ChevronRight } from "lucide-react";
import openingBackground from "../../public/opening animation assets/backround.webp";
import schoolBuilding from "../../public/opening animation assets/building_left.webp";
import blueBuilding from "../../public/opening animation assets/building_rigth.webp";
import finalScene from "../../public/opening animation assets/hasil_akhir.webp";

gsap.registerPlugin(CustomEase);
const buildingEase = CustomEase.create("sija-opening", "0.22, 1, 0.36, 1");

export default function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const openingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = sectionRef.current;
    const opening = openingRef.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!root || !opening || motion.matches) return;

    // Keep the static hero available if the opening assets are slow or fail.
    let canPlay = true;
    const deadline = window.setTimeout(() => { canPlay = false; }, 1200);
    const context = gsap.context(() => {}, root);
    const leaveFullscreen = () => opening.removeAttribute("data-fullscreen");

    const startOpening = async () => {
      const images = Array.from(opening.querySelectorAll("img"));
      try {
        await Promise.all(images.map((image) => image.decode()));
      } catch {
        return;
      }
      if (!canPlay || motion.matches || root.contains(document.activeElement)) return;
      window.clearTimeout(deadline);

      context.add(() => {
        const timeline = gsap.timeline();
        timeline
          .call(() => opening.setAttribute("data-fullscreen", ""), [], 0)
          .set("[data-opening-layers]", { autoAlpha: 1 }, 0)
          .set("[data-opening-final], [data-opening-reveal]", { autoAlpha: 0 }, 0)
          .set("[data-opening-left]", { xPercent: -105 }, 0)
          .set("[data-opening-right]", { xPercent: 105 }, 0)
          .to("[data-opening-left]", { xPercent: 0, duration: 0.9, ease: buildingEase }, 0.15)
          .to("[data-opening-right]", { xPercent: 0, duration: 0.9, ease: buildingEase }, 0.3)
          .to("[data-opening-final]", { autoAlpha: 1, duration: 0.2, ease: "none" }, 1.2)
          .set("[data-opening-layers]", { autoAlpha: 0 }, 1.4)
          .call(leaveFullscreen, [], 1.4)
          .to("[data-opening-reveal]", { autoAlpha: 1, duration: 0.25, ease: "power2.out" }, 1.4);
      });
    };

    const stopOpening = () => {
      canPlay = false;
      window.clearTimeout(deadline);
      context.revert();
      leaveFullscreen();
    };

    void startOpening();
    motion.addEventListener("change", stopOpening);
    return () => {
      motion.removeEventListener("change", stopOpening);
      stopOpening();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="hero"
      aria-labelledby="hero-heading"
      className="relative overflow-hidden bg-surface-white text-center"
    >
      <div aria-hidden="true" className="relative aspect-[2/1]">
        <div
          ref={openingRef}
          className="group pointer-events-none absolute inset-0 grid place-items-center bg-surface-ice data-[fullscreen]:pointer-events-auto data-[fullscreen]:fixed data-[fullscreen]:z-[100] data-[fullscreen]:bg-ink-navy"
        >
          <div
            data-opening-canvas
            className="relative aspect-[2/1] w-full overflow-hidden group-data-[fullscreen]:max-w-[200dvh]"
          >
            <div data-opening-layers className="invisible absolute inset-0">
              <Image src={openingBackground} alt="" fill sizes="100vw" loading="eager" />
              <div className="absolute -top-[5%] -left-[6.33%] w-[57.27%]">
                <Image
                  data-opening-left
                  src={schoolBuilding}
                  alt=""
                  sizes="57vw"
                  loading="eager"
                  className="block h-auto w-full"
                />
              </div>
              <div className="absolute -top-[10.83%] left-[74.18%] w-[40.6%]">
                <Image
                  data-opening-right
                  src={blueBuilding}
                  alt=""
                  sizes="41vw"
                  loading="eager"
                  className="block h-auto w-full"
                />
              </div>
              <div
                className="absolute inset-0"
                style={{
                  clipPath: "polygon(0 56%, 2.4% 56.8%, 4.3% 60%, 6.1% 57.7%, 8.2% 56.8%, 10.1% 57.8%, 12.2% 56.6%, 14.3% 57.5%, 15.8% 60.2%, 16.9% 64%, 18.6% 64%, 20.4% 65.4%, 22.3% 68.8%, 22.5% 71.6%, 24.5% 74.5%, 24.9% 78%, 23.5% 79.6%, 17% 79.5%, 10% 82%, 0 85.1%)",
                }}
              >
                <Image src={openingBackground} alt="" fill sizes="100vw" loading="eager" />
              </div>
            </div>
            <div data-opening-final className="absolute inset-0">
              <Image src={finalScene} alt="" fill sizes="100vw" preload />
            </div>
          </div>
        </div>
      </div>

      <div
        data-opening-reveal
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden bg-ink-navy/60 lg:landscape:block"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-16 bg-linear-to-b from-transparent to-surface-white lg:landscape:block xl:h-24"
        data-opening-reveal
      />

      <div
        data-opening-reveal
        className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 py-10 lg:landscape:absolute lg:landscape:inset-0 lg:landscape:justify-center"
      >
        {/* Eyebrow Pill */}
        <p
          className="inline-flex items-center justify-center rounded-full bg-ink-navy px-4 py-1.5 text-xs font-bold tracking-wide text-surface-white sm:px-5 sm:py-2 sm:text-sm"
        >
          Program Sekolah 4 Tahun • SMKN 26 Jakarta
        </p>

        {/* Hero Headline */}
        <h1
          id="hero-heading"
          className="mt-6 text-[1.7rem] font-black italic uppercase leading-[1.08] tracking-tight sm:mt-7 sm:text-5xl md:text-6xl lg:text-[4rem] xl:text-[4.5rem]"
        >
          <span className="block text-ink-navy lg:landscape:text-surface-white">
            SISTEM INFORMASI,
          </span>
          <span className="mt-1 block text-brand-orange lg:landscape:text-brand-peach">
            JARINGAN &amp; APLIKASI
          </span>
        </h1>

        {/* Subtitle */}
        <p
          className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-text-muted sm:mt-6 sm:text-base md:text-lg lg:landscape:text-surface-white"
        >
          Selamat datang di halaman resmi Jurusan SIJA SMKN 26 Jakarta.
          Membekali siswa dengan kompetensi rekayasa perangkat lunak, jaringan,
          dan komputasi awan berstandar industri.
        </p>

        {/* CTA Actions */}
        <div className="mt-7 flex w-full max-w-xs flex-col items-stretch justify-center gap-3 sm:mt-9 sm:w-auto sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
          <a
            href="#kompetensi"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-cta-blue px-7 py-3.5 text-sm font-bold text-surface-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_#051329] active:translate-y-0 active:shadow-none brutal-focus sm:text-base"
          >
            <span>Pelajari Jurusan</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>

          <a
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
