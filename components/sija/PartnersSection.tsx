import Image from "next/image";
import { partners } from "@/data/sija";

const PartnersSection = () => {
  const midpoint = Math.ceil(partners.length / 2);
  const rows = [partners.slice(0, midpoint), partners.slice(midpoint)];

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
        {partners.length === 0 && (
          <p className="brutal-border brutal-shadow-md mt-8 rounded-2xl bg-surface-white p-5 text-text-body">
            Informasi mitra industri SIJA belum dipublikasikan.
          </p>
        )}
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
                    inert={duplicate || undefined}
                    className={duplicate ? "mitra-marquee-row mitra-marquee-duplicate" : "mitra-marquee-row"}
                  >
                    {row.map(({ id, name, logo }) => (
                      <li key={id} className="mitra-marquee-logo">
                        {logo ? (
                          <Image
                            src={logo.src}
                            alt={duplicate ? "" : logo.alt || name}
                            fill
                            sizes="(min-width: 640px) 160px, 112px"
                            className="object-contain"
                          />
                        ) : (
                          <span className="text-center text-sm font-semibold text-ink-navy">
                            {name}
                          </span>
                        )}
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
        </div>
      )}
    </section>
  );
};

export default PartnersSection;
