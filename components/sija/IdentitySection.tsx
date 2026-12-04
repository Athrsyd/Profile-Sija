"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Camera } from "lucide-react";

const WearpackTryOnModal = dynamic(
  () => import("./wearpack/WearpackTryOnModal"),
  { ssr: false },
);

export default function IdentitySection() {
  const [isTryOnOpen, setIsTryOnOpen] = useState(false);

  return (
    <section
      id="identitas"
      aria-labelledby="identitas-wearpack-heading"
      className="bg-surface-white px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center">
        <h2
          id="identitas-wearpack-heading"
          className="text-center text-[2.35rem] font-black italic uppercase leading-none tracking-tight text-brand-orange sm:text-6xl md:text-7xl lg:text-[5.25rem] xl:text-[6rem]"
        >
          WEARPACK SIJA
        </h2>

        <div className="relative mt-8 w-[340px] max-w-full sm:mt-10 sm:w-[440px] md:mt-12 md:w-[500px] lg:w-[560px] xl:w-[640px]">
          <Image
            src="/wp/wp.png"
            alt="Siswa dan siswi mengenakan seragam wearpack resmi Jurusan SIJA SMKN 26 Jakarta"
            width={960}
            height={821}
            sizes="(min-width: 1280px) 640px, (min-width: 1024px) 560px, (min-width: 768px) 500px, (min-width: 640px) 440px, 340px"
            className="h-auto w-full select-none object-contain drop-shadow-[0_2px_10px_rgba(5,19,41,0.16)]"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-6 -bottom-4 h-[36%] bg-linear-to-t from-surface-white from-28% via-surface-white/85 via-58% to-transparent"
          />
        </div>

        <button
          type="button"
          onClick={() => setIsTryOnOpen(true)}
          className="brutal-border brutal-shadow-md brutal-interactive brutal-focus mt-7 inline-flex cursor-pointer items-center gap-2.5 rounded-2xl bg-cta-blue px-7 py-3.5 text-sm font-extrabold text-surface-white sm:mt-8 sm:px-8 sm:py-4 sm:text-base"
        >
          <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Coba Wearpack</span>
          <span className="rounded-md bg-ink-navy px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-surface-white">
            3D AR
          </span>
        </button>
      </div>

      {isTryOnOpen && (
        <WearpackTryOnModal
          isOpen={isTryOnOpen}
          onClose={() => setIsTryOnOpen(false)}
        />
      )}
    </section>
  );
}
