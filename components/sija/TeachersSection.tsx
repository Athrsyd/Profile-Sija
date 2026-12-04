import Image from "next/image";

interface TeacherProfile {
  number: string;
  name: string;
  degree: string;
  initials: string;
  role: string;
  isHead?: boolean;
  photoSrc: string | null;
  photoAlt: string;
}

const TEACHERS_HEADER = {
  headingPrefix: "Tenaga Pengajar",
  headingHighlight: "SIJA",
  description:
    "Tim pendidik Program Keahlian Sistem Informasi, Jaringan, dan Aplikasi SMKN 26 Jakarta.",
  countLabel: "Tenaga Pengajar",
} as const;

const TEACHERS: readonly TeacherProfile[] = [
  {
    number: "01",
    name: "Kuri Asih",
    degree: "S.E., M.Kom.",
    initials: "KA",
    role: "Kepala Jurusan SIJA",
    isHead: true,
    photoSrc: null,
    photoAlt: "Foto resmi Ibu Kuri Asih, Kepala Jurusan SIJA SMKN 26 Jakarta",
  },
  {
    number: "02",
    name: "Miswan",
    degree: "M.Kom.",
    initials: "MW",
    role: "Guru SIJA",
    photoSrc: null,
    photoAlt: "Foto resmi Bapak Miswan, Guru SIJA SMKN 26 Jakarta",
  },
  {
    number: "03",
    name: "Purwanto",
    degree: "M.Kom.",
    initials: "PW",
    role: "Guru SIJA",
    photoSrc: null,
    photoAlt: "Foto resmi Bapak Purwanto, Guru SIJA SMKN 26 Jakarta",
  },
  {
    number: "04",
    name: "Rizqo",
    degree: "M.Kom.",
    initials: "RQ",
    role: "Guru SIJA",
    photoSrc: null,
    photoAlt: "Foto resmi Bapak Rizqo, Guru SIJA SMKN 26 Jakarta",
  },
];

function PortraitPlaceholder({
  initials,
  isHead,
}: {
  initials: string;
  isHead: boolean;
}) {
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-end overflow-hidden ${
        isHead ? "bg-surface-ice" : "bg-placeholder"
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-3.5 top-3 select-none font-mono text-4xl font-black tracking-tighter ${
          isHead ? "text-ink-navy/[0.08]" : "text-ink-navy/[0.06]"
        }`}
      >
        {initials}
      </span>

      <svg
        aria-hidden="true"
        viewBox="0 0 240 260"
        className={`h-[84%] w-auto transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
          isHead ? "text-ink-navy/20" : "text-ink-navy/15"
        }`}
        fill="currentColor"
      >
        <circle cx="120" cy="116" r="36" />
        <path d="M34 260c0-52 38.5-94 86-94s86 42 86 94H34Z" />
      </svg>

      <span className="pointer-events-none absolute inset-x-3 bottom-3 text-center text-[11px] font-medium tracking-wide text-text-muted">
        Foto segera tersedia
      </span>
    </div>
  );
}

function TeacherCard({ teacher }: { teacher: TeacherProfile }) {
  const isHead = Boolean(teacher.isHead);

  return (
    <article className="group brutal-border brutal-shadow-md flex h-full flex-col overflow-hidden rounded-2xl bg-surface-white transition-[transform,box-shadow] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_#051329]">
      {/* Portrait Frame */}
      <div className="relative aspect-[4/4.2] w-full overflow-hidden border-b-2 border-ink-navy sm:aspect-[4/5]">
        <span
          aria-hidden="true"
          className={`brutal-border-thin brutal-shadow-xs absolute left-3.5 top-3.5 z-10 rounded-lg px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider ${
            isHead
              ? "bg-brand-orange text-surface-white"
              : "bg-surface-white text-ink-navy"
          }`}
        >
          {teacher.number}
        </span>

        {teacher.photoSrc ? (
          <Image
            src={teacher.photoSrc}
            alt={teacher.photoAlt}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <PortraitPlaceholder initials={teacher.initials} isHead={isHead} />
        )}
      </div>

      {/* Identity Footer */}
      <div
        className={`flex flex-1 flex-col p-5 ${
          isHead ? "bg-brand-peach" : "bg-surface-white"
        }`}
      >
        <h3 className="mb-4 text-lg font-extrabold leading-tight tracking-tight text-ink-navy sm:text-xl">
          <span>{teacher.name}</span>
          <span className="sr-only">, </span>
          <span
            className={`mt-1 block font-mono text-xs font-semibold tracking-normal ${
              isHead ? "text-ink-navy/75" : "text-text-muted"
            }`}
          >
            {teacher.degree}
          </span>
        </h3>

        <div
          className={`mt-auto pt-4 ${
            isHead
              ? "border-t-[1.5px] border-ink-navy/20"
              : "border-t-[1.5px] border-ink-navy/15"
          }`}
        >
          {isHead ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-ink-navy px-3.5 py-1.5 text-xs font-bold text-surface-white">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-orange"
              />
              {teacher.role}
            </span>
          ) : (
            <span className="brutal-border-thin inline-flex items-center rounded-full bg-surface-ice px-3.5 py-1 text-xs font-bold text-ink-navy">
              {teacher.role}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export default function TeachersSection() {
  return (
    <section
      id="guru"
      aria-labelledby="guru-sija-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h2
            id="guru-sija-heading"
            className="text-3xl font-black leading-[1.12] tracking-tight text-ink-navy sm:text-4xl lg:text-[2.75rem]"
          >
            {TEACHERS_HEADER.headingPrefix}{" "}
            <span className="text-brand-orange">
              {TEACHERS_HEADER.headingHighlight}
            </span>
          </h2>

          <div aria-hidden="true" className="mt-3 flex items-center gap-1.5">
            <span className="h-[3px] w-12 rounded-full bg-ink-navy" />
            <span className="h-[3px] w-3 rounded-full bg-brand-orange" />
          </div>

          <p className="mt-4 text-sm leading-relaxed text-text-muted sm:text-[15px]">
            {TEACHERS_HEADER.description}
          </p>
        </div>

        <div className="brutal-border-thin brutal-shadow-xs inline-flex w-fit items-center gap-2.5 self-start rounded-full bg-surface-white px-4 py-2 sm:self-end">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-[2px] bg-brand-orange"
          />
          <span className="font-mono text-xs font-bold text-ink-navy">
            {String(TEACHERS.length).padStart(2, "0")}
          </span>
          <span className="text-xs font-semibold text-text-muted">
            {TEACHERS_HEADER.countLabel}
          </span>
        </div>
      </header>

      <ul className="mt-8 grid grid-cols-1 gap-5 sm:mt-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {TEACHERS.map((teacher) => (
          <li key={teacher.number} className="h-full">
            <TeacherCard teacher={teacher} />
          </li>
        ))}
      </ul>
    </section>
  );
}
