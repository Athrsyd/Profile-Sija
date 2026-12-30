import Image from "next/image";

type LogoProps = {
  name: string;
  logo: string;
  icon?: boolean;
  compact?: boolean;
  // Compensate for whitespace inside the source image.
  logoScale?: number;
};

export default function PartnerLogo({ name, logo, icon, compact, logoScale = 1 }: LogoProps) {
  const label = name.replace(/^(PT|CV) /, "").split(" (")[0];
  if (compact) {
    return (
      <span className="mitra-tile">
        <span className="mitra-mark">
          {logo ? (
            <Image
              src={logo}
              alt=""
              width={132}
              height={48}
              unoptimized
              style={{ objectFit: "contain", transform: `scale(${logoScale})` }}
            />
          ) : (
            <span className="mitra-initials" aria-hidden="true">
              {label.split(/\s+/).slice(0, 3).map(word => word[0]).join("")}
            </span>
          )}
        </span>
        <span className="mitra-caption">{label}</span>
      </span>
    );
  }
  if (!logo) return <span className="text-center font-black leading-tight">{label}</span>;
  return (
    <Image src={logo} alt={name} width={320} height={144} unoptimized
      className={icon ? "size-10 object-contain sm:size-12" : "h-full w-full object-contain"} />
  );
}
