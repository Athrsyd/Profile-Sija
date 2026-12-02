import Image from "next/image";
import { demoAchievements } from "@/data/sija";
import type { Achievement } from "@/types/sija";

const AchievementsSection = ({ achievements = [] }: { achievements?: Achievement[] }) => {
  const showDemo = process.env.NODE_ENV === "development" && achievements.length === 0;
  const entries = showDemo ? demoAchievements : [...achievements].sort(
    (a, b) => b.year - a.year || (b.date ?? "").localeCompare(a.date ?? ""),
  );

  return (
    <section
      id="prestasi"
      aria-labelledby="prestasi-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <div className="surface-ice-container px-6 py-10 sm:px-10 lg:p-14">
        <h2
          id="prestasi-heading"
          className="text-3xl font-black tracking-tight text-ink-navy sm:text-5xl"
        >
          Prestasi <span className="rounded-lg bg-brand-orange px-2">Siswa SIJA</span>
        </h2>

        {entries.length > 0 ? (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map((entry) => {
              const { id, image, event, award, year, date, category, level, sourceUrl } = entry;
              return (
                <li
                  key={id}
                  className="brutal-border brutal-shadow-md overflow-hidden rounded-2xl bg-brand-peach"
                >
                  <div className="relative grid aspect-video place-items-center border-b-2 border-ink-navy bg-placeholder">
                    {image ? (
                      <Image
                        src={image.src}
                        alt={image.alt}
                        fill
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover"
                      />
                    ) : (
                      <span className="text-sm text-text-muted">Foto belum tersedia</span>
                    )}
                  </div>
                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-ink-navy px-3 py-1 text-sm font-bold text-surface-white">
                        {award}
                      </span>
                      <time dateTime={date ?? String(year)} className="text-sm font-semibold text-text-body">
                        {year}
                      </time>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-ink-navy">{event}</h3>
                    <p className="mt-1 text-sm text-text-body">
                      {entry.kind === "group" ? "Kelompok" : "Individu"} · {category}
                      {level && <> · {level}</>}
                    </p>
                    {entry.kind === "group" ? (
                      (entry.teamName || !!entry.members?.length) && (
                        <div className="mt-4 border-t border-ink-navy pt-3 text-sm text-text-body">
                          {entry.teamName && <p className="font-semibold">{entry.teamName}</p>}
                          {!!entry.members?.length && (
                            <ul className="mt-1 list-disc space-y-1 pl-5">
                              {entry.members.map(({ name, studentClass }, index) => (
                                <li key={index}>
                                  {name}{studentClass && <> · {studentClass}</>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )
                    ) : (entry.name || entry.studentClass) && (
                      <p className="mt-4 border-t border-ink-navy pt-3 text-sm text-text-body">
                        {entry.name && <span className="font-semibold">{entry.name}</span>}
                        {entry.name && entry.studentClass && " · "}
                        {entry.studentClass}
                      </p>
                    )}
                    {sourceUrl && (
                      <a
                        href={sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="brutal-focus mt-4 inline-block text-sm font-bold text-ink-navy underline"
                      >
                        Sumber prestasi
                        <span className="sr-only"> {event} (buka di tab baru)</span>
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="brutal-border brutal-shadow-md mt-8 rounded-2xl bg-brand-peach p-5">
            <p className="text-text-body">Belum ada prestasi SIJA yang dipublikasikan di halaman ini.</p>
          </div>
        )}

        <a
          href="https://smkn26jkt.sch.id/prestasi"
          target="_blank"
          rel="noopener noreferrer"
          className="brutal-border brutal-shadow-sm brutal-focus mt-7 inline-flex items-center gap-2 rounded-full bg-ink-navy px-4 py-3 text-sm font-bold text-surface-white hover:bg-surface-white hover:text-ink-navy"
        >
          Lihat prestasi SMKN 26 Jakarta
          <span aria-hidden="true">↗</span>
          <span className="sr-only">(buka di tab baru)</span>
        </a>
      </div>
    </section>
  );
};

export default AchievementsSection;
