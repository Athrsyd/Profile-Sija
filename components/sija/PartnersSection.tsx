import Link from "next/link";
import partners from "@/data/partners.json";
import PartnerLogo from "./PartnerLogo";

const rows = [0, 1, 2].map(index => partners.filter((_, i) => i % 3 === index));

export default function PartnersSection() {
  return (
    <section
      id="mitra"
      aria-labelledby="mitra-heading"
      className="py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl  px-6 sm:px-10 lg:px-14">
        <h2
          id="mitra-heading"
          className="text-3xl font-black tracking-tight text-ink-navy sm:text-5xl"
        >
          Mitra <span className="rounded-lg bg-brand-orange px-2">Industri</span>
        </h2>
        <p className="mt-4 text-text-muted">Pilih perusahaan untuk melihat profil dan posisi PKL.</p>
      </div>

      {partners.length > 0 && (
        <div className="mt-8">
          <input id="mitra-pause" type="checkbox" className="mitra-marquee-pause sr-only" />
          <div className="mitra-marquee-viewport">
            {rows.map((row, index) => row.length > 0 && (
              <div key={index} className="mitra-marquee-track">
                {[false, true].map((duplicate) => (
                  <ul
                    key={String(duplicate)}
                    aria-hidden={duplicate || undefined}
                    className={duplicate ? "mitra-marquee-row mitra-marquee-duplicate" : "mitra-marquee-row"}
                  >
                    {row.map(partner => (
                      <li key={partner.id}>
                        <Link href={`/program/jurusan/sija/mitra/${partner.id}`} prefetch={false}
                          tabIndex={duplicate ? -1 : 0} aria-label={partner.name}
                          className="block rounded-2xl text-ink-navy brutal-focus">
                          <PartnerLogo {...partner} compact />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            ))}
          </div>
          <label htmlFor="mitra-pause" className="mitra-marquee-control">
            Jeda animasi logo
          </label>
          <details className="mx-auto mt-5 max-w-7xl px-6 sm:px-10 lg:px-14">
            <summary className="w-fit cursor-pointer font-bold underline underline-offset-4">Lihat semua mitra ({partners.length})</summary>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map(({id, name}) => (
                <li key={id}>
                  <Link href={`/program/jurusan/sija/mitra/${id}`} prefetch={false}
                    className="block rounded-xl border-2 border-ink-navy bg-white p-3 font-bold hover:bg-brand-peach">
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
