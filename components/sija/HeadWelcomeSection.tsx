import Image from "next/image";

interface HeadGreetingProfile {
  name: string;
  degree: string;
  role: string;
  badgeLabel: string;
  photoSrc: string | null;
  photoAlt: string;
  photoPlaceholderNote: string;
}

interface HeadGreetingContent {
  eyebrow: string;
  headingPrimary: string;
  headingHighlight: string;
  subheading: string;
  paragraphs: readonly string[];
  closingSalutation: string;
}

const HEAD_PROFILE: HeadGreetingProfile = {
  name: "Kuri Asih",
  degree: "S.E., M.Kom.",
  role: "Kepala Kompetensi Keahlian SIJA",
  badgeLabel: "SIJA",
  photoSrc: null,
  photoAlt:
    "Foto resmi Ibu Kuri Asih, Kepala Kompetensi Keahlian SIJA SMKN 26 Jakarta",
  photoPlaceholderNote: "Ganti dengan foto resmi Ibu Kuri Asih",
};

const HEAD_GREETING: HeadGreetingContent = {
  eyebrow: "SAMBUTAN KAKOMLI",
  headingPrimary: "Sambutan",
  headingHighlight: "Kepala Kompetensi Keahlian (KaKomLi)",
  subheading: "Selamat Datang di Jurusan SIJA",
  paragraphs: [
    "Salam sejahtera bagi kita semua. Selamat datang di website resmi Jurusan Sistem Informasi, Jaringan, dan Aplikasi (SIJA). Kami menyambut dengan hangat para siswa, orang tua, dan seluruh pengunjung yang telah meluangkan waktu untuk mengenal jurusan kami.",
    "SIJA hadir dengan visi mencetak lulusan yang unggul di bidang teknologi informasi, mulai dari pengelolaan sistem dan jaringan hingga pengembangan aplikasi. Melalui pembelajaran berbasis praktik dan proyek nyata, kami membekali siswa dengan kompetensi yang relevan dengan kebutuhan industri.",
  ],
  closingSalutation: "Hormat kami,",
};

function AvatarSilhouette() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 240"
      className="h-full w-full text-slate-300"
      fill="currentColor"
    >
      <circle cx="120" cy="108" r="34" />
      <path d="M48 240c0-42 32.2-74 72-74s72 32 72 74H48Z" />
    </svg>
  );
}

function ProfilePortraitCard({ profile }: { profile: HeadGreetingProfile }) {
  return (
    <div className="brutal-border brutal-shadow-md relative aspect-[4/4.2] w-full overflow-hidden rounded-2xl bg-placeholder md:aspect-auto md:min-h-[260px] md:flex-1">
      {/* <span className="absolute left-3.5 top-3.5 z-10 rounded-full bg-brand-orange px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-surface-white">
        {profile.badgeLabel}
      </span> */}

      {profile.photoSrc ? (
        <Image
          src={profile.photoSrc}
          alt={profile.photoAlt}
          fill
          sizes="(min-width: 1024px) 360px, (min-width: 768px) 240px, 100vw"
          className="object-cover object-top"
        />
      ) : (
        <div className="relative flex h-full w-full items-end justify-center">
          <AvatarSilhouette />
          <p className="absolute inset-x-6 bottom-5 text-center text-xs font-medium leading-snug text-text-muted">
            {profile.photoPlaceholderNote}
          </p>
        </div>
      )}
    </div>
  );
}

function formatFullName(profile: HeadGreetingProfile) {
  return `${profile.name}, ${profile.degree}`;
}

function ProfileIdentityCard({ profile }: { profile: HeadGreetingProfile }) {
  return (
    <div className="brutal-border brutal-shadow-md rounded-2xl bg-brand-peach px-5 py-4 sm:px-6 sm:py-5">
      <p className="text-base font-extrabold tracking-tight text-ink-navy sm:text-lg lg:text-xl">
        {formatFullName(profile)}
      </p>
      <span className="mt-3 inline-flex items-center rounded-full bg-ink-navy px-4 py-1.5 text-xs font-bold text-surface-white">
        {profile.role}
      </span>
    </div>
  );
}

function GreetingMessage({
  content,
  profile,
}: {
  content: HeadGreetingContent;
  profile: HeadGreetingProfile;
}) {
  const fullName = formatFullName(profile);

  return (
    <div className="flex flex-col justify-between md:h-full">
      <div>
        {/* <span className="inline-flex items-center gap-2 rounded-full bg-ink-navy px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-surface-white">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-brand-orange"
          />
          {content.eyebrow}
        </span> */}

        <h2
          id="sambutan-kajur-heading"
          className="mt-4 text-xl font-black leading-[1.15] tracking-tight text-ink-navy sm:text-2xl lg:text-[1.75rem] xl:text-[2rem]"
        >
          <span className="block">{content.headingPrimary}</span>
          <span className="block text-brand-orange lg:whitespace-nowrap">
            {content.headingHighlight}
          </span>
        </h2>

        <h3 className="mt-4 text-base font-extrabold text-ink-navy sm:text-lg">
          {content.subheading}
        </h3>

        <div className="mt-4 space-y-4 text-justify text-sm leading-relaxed text-text-body sm:text-[15px] lg:text-base">
          {content.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </div>

      <footer className="mt-7 border-t-[1.5px] border-ink-navy pt-5">
        <p className="text-xs font-medium text-text-muted sm:text-sm">
          {content.closingSalutation}
        </p>
        <p className="mt-1 text-base font-extrabold text-ink-navy sm:text-lg">
          {fullName}
        </p>
        <p className="text-xs font-medium text-text-muted sm:text-sm">
          {profile.role}
        </p>
      </footer>
    </div>
  );
}

export default function HeadWelcomeSection() {
  return (
    <section
      id="sambutan"
      aria-labelledby="sambutan-kajur-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <div className="surface-ice-container p-5 sm:p-8 md:p-10 lg:p-12 xl:p-14">
        <div className="grid grid-cols-1 items-stretch gap-7 md:grid-cols-[240px_1fr] md:gap-8 lg:grid-cols-[360px_1fr] lg:gap-12 xl:grid-cols-[380px_1fr]">
          <aside className="flex flex-col gap-3.5 md:h-full">
            <ProfilePortraitCard profile={HEAD_PROFILE} />
            <ProfileIdentityCard profile={HEAD_PROFILE} />
          </aside>

          <GreetingMessage content={HEAD_GREETING} profile={HEAD_PROFILE} />
        </div>
      </div>
    </section>
  );
}
