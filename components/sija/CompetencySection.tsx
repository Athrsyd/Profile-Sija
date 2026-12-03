"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  Cloud,
  CodeXml,
  Cpu,
  Minus,
  Network,
  Plus,
  ShieldCheck,
} from "lucide-react";

interface CompetencyItem {
  number: string;
  title: string;
  summary: string;
  icon: LucideIcon;
  scopes: readonly string[];
}

interface CurriculumSource {
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
}

const COMPETENCY_HEADER = {
  headingPrefix: "Kompetensi Keahlian",
  headingHighlight: "SIJA",
  description:
    "SIJA membekali peserta didik dengan pengetahuan dan keterampilan di bidang teknologi informasi, mulai dari pengelolaan infrastruktur jaringan hingga pengembangan sistem dan aplikasi digital.",
} as const;

const COMPETENCIES: readonly CompetencyItem[] = [
  {
    number: "01",
    title: "Instalasi dan Konfigurasi Jaringan Komputer",
    summary:
      "Pemasangan jaringan kabel dan nirkabel serta konfigurasi perangkat.",
    icon: Network,
    scopes: [
      "Pemasangan jaringan kabel/nirkabel",
      "Konfigurasi perangkat",
      "Pengujian koneksi",
      "Dokumentasi",
    ],
  },
  {
    number: "02",
    title: "Sistem Keamanan Jaringan",
    summary:
      "Perlindungan jaringan, pengaturan firewall, dan pembatasan hak akses.",
    icon: ShieldCheck,
    scopes: [
      "Perlindungan jaringan",
      "Pengaturan firewall",
      "Pembatasan hak akses",
    ],
  },
  {
    number: "03",
    title: "Layanan dan Infrastruktur Cloud",
    summary:
      "Pengelolaan server, virtualisasi, otomasi, dan pemantauan layanan cloud.",
    icon: Cloud,
    scopes: [
      "Pengelolaan server",
      "Virtualisasi",
      "Otomasi",
      "Pemantauan layanan cloud",
    ],
  },
  {
    number: "04",
    title: "Sistem Informasi dan Aplikasi",
    summary:
      "Pengembangan dan pengujian aplikasi, UI/UX, basis data, serta REST API.",
    icon: CodeXml,
    scopes: [
      "Pengembangan dan pengujian aplikasi",
      "UI/UX",
      "Basis data",
      "Integrasi frontend/backend dan REST API",
    ],
  },
  {
    number: "05",
    title: "Internet of Things (IoT)",
    summary:
      "Integrasi sensor, aktuator, dan mikrokontroler serta otomatisasi perangkat.",
    icon: Cpu,
    scopes: [
      "Integrasi sensor",
      "Integrasi aktuator",
      "Mikrokontroler",
      "Otomatisasi perangkat",
    ],
  },
];

const CURRICULUM_SOURCE: CurriculumSource = {
  eyebrow: "SUMBER KURIKULUM",
  title: "Keputusan Kepala BSKAP Nomor 046/H/KR/2025",
  description:
    "Capaian Pembelajaran SMK/MAK, Lampiran III : Sistem Informasi, Jaringan, dan Aplikasi (SIJA), Fase F.",
  ctaLabel: "Buka dokumen resmi",
  href: "https://bpmpbabel.kemendikdasmen.go.id/PPID/wp-content/uploads/2025/07/KepKaBSKAP-046_2025-ttg-CP.pdf",
};

function SectionHeader() {
  return (
    <header className="max-w-3xl">
      <h2
        id="kompetensi-keahlian-heading"
        className="text-3xl font-black leading-[1.12] tracking-tight text-ink-navy sm:text-4xl lg:text-[2.75rem]"
      >
        {COMPETENCY_HEADER.headingPrefix}{" "}
        <span className="text-brand-orange">
          {COMPETENCY_HEADER.headingHighlight}
        </span>
      </h2>

      <span
        aria-hidden="true"
        className="mt-3 block h-[3px] w-14 rounded-full bg-ink-navy"
      />

      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-[15px]">
        {COMPETENCY_HEADER.description}
      </p>
    </header>
  );
}

function CompetencyCard({
  item,
  isExpanded,
  onToggle,
}: {
  item: CompetencyItem;
  isExpanded: boolean;
  onToggle: (number: string) => void;
}) {
  const Icon = item.icon;
  const panelId = `competency-scope-${item.number}`;

  return (
    <article
      className={`group brutal-border brutal-shadow-md brutal-interactive relative flex h-full min-h-[252px] flex-col rounded-2xl p-5 sm:p-6 ${
        isExpanded ? "bg-brand-peach" : "bg-surface-white"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`brutal-border-thin flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${
              isExpanded
                ? "bg-brand-orange text-ink-navy"
                : "bg-surface-ice text-ink-navy"
            }`}
          >
            <Icon className="h-5 w-5" />
          </span>

          <span className="font-mono text-xs font-bold text-ink-navy/70">
            {item.number}
          </span>
        </div>

        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          aria-label={`${isExpanded ? "Tutup" : "Buka"} cakupan ${item.title}`}
          onClick={() => onToggle(item.number)}
          className={`brutal-border-thin brutal-focus flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 after:absolute after:inset-0 after:rounded-2xl ${
            isExpanded
              ? "bg-ink-navy text-surface-white"
              : "bg-surface-white text-ink-navy group-hover:bg-ink-navy group-hover:text-surface-white"
          }`}
        >
          {isExpanded ? (
            <Minus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          )}
        </button>
      </div>

      <h3 className="mt-4 text-base font-extrabold leading-snug tracking-tight text-ink-navy sm:text-lg">
        {item.title}
      </h3>

      <p className="mt-2 text-xs leading-relaxed text-text-body sm:text-[13px]">
        {item.summary}
      </p>

      {isExpanded && (
        <div
          id={panelId}
          className="mt-4 border-t-[1.5px] border-ink-navy/25 pt-4"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-navy/75">
            Cakupan
          </p>
          <ul className="mt-2.5 space-y-2">
            {item.scopes.map((scope) => (
              <li
                key={scope}
                className="flex items-start gap-2.5 text-xs font-medium leading-snug text-ink-navy sm:text-[13px]"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-[2px] bg-brand-orange"
                />
                <span>{scope}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

function CurriculumSourceCard({ source }: { source: CurriculumSource }) {
  return (
    <aside className="brutal-border brutal-shadow-md brutal-interactive flex h-full min-h-[252px] flex-col justify-between rounded-2xl bg-ink-navy p-5 text-surface-white sm:p-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-surface-ice/75">
          {source.eyebrow}
        </p>

        <h3 className="mt-2 text-base font-extrabold leading-snug tracking-tight text-surface-white sm:text-lg">
          {source.title}
        </h3>

        <p className="mt-2 text-xs leading-relaxed text-surface-ice/80 sm:text-[13px]">
          {source.description}
        </p>
      </div>

      <a
        href={source.href}
        target="_blank"
        rel="noopener noreferrer"
        className="brutal-focus mt-5 inline-flex w-fit items-center gap-1.5 rounded-full bg-brand-peach px-4 py-2 text-xs font-extrabold text-ink-navy transition-colors duration-150 hover:bg-brand-orange hover:text-surface-white"
      >
        <span>{source.ctaLabel}</span>
        <ArrowUpRight className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
      </a>
    </aside>
  );
}

export default function CompetencySection() {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  function handleToggle(number: string) {
    setExpandedIds((prev) => ({
      ...prev,
      [number]: !prev[number],
    }));
  }

  return (
    <section
      id="kompetensi"
      aria-labelledby="kompetensi-keahlian-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <SectionHeader />

      <div className="mt-8 grid grid-cols-1 items-stretch gap-5 sm:mt-10 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {COMPETENCIES.map((item) => (
          <CompetencyCard
            key={item.number}
            item={item}
            isExpanded={Boolean(expandedIds[item.number])}
            onToggle={handleToggle}
          />
        ))}

        <CurriculumSourceCard source={CURRICULUM_SOURCE} />
      </div>
    </section>
  );
}
