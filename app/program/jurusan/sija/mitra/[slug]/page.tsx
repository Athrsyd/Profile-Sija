import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness } from "lucide-react";
import PartnerLogo from "@/components/sija/PartnerLogo";
import partners from "@/data/partners.json";

const base = "/program/jurusan/sija";
type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return partners.map(({ id }) => ({ slug: id }));
}

async function getPartner({ params }: Props) {
  const { slug } = await params;
  return partners.find(p => p.id === slug) ?? notFound();
}

export async function generateMetadata(props: Props) {
  return { title: (await getPartner(props)).name + " | Mitra Industri SIJA" };
}

export default function PartnerPage(props: Props) {
  return (
    <Suspense fallback={<main id="main-content" className="min-h-screen bg-surface-ice p-10 font-bold" role="status">Memuat profil mitra…</main>}>
      <PartnerProfile {...props} />
    </Suspense>
  );
}

async function PartnerProfile(props: Props) {
  const company = await getPartner(props);
  const related = partners.filter(p => p !== company && p.count)
    .sort((a,b) => Number(b.roles.some(role => company.roles.includes(role))) -
      Number(a.roles.some(role => company.roles.includes(role)))).slice(0,3);

  return (
    <main id="main-content" className="bg-surface-ice text-ink-navy">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-10 sm:py-16">
        <Link href={base + "#mitra"} className="inline-flex items-center gap-2 font-bold hover:underline">
          <ArrowLeft size={19}/> Semua mitra industri
        </Link>
        <header className="mt-7 grid items-center gap-7 sm:grid-cols-[1fr_28%]">
          <div>
            <span className="inline-block rounded-lg bg-brand-orange px-3 py-1 text-sm font-black">Mitra Industri SIJA</span>
            <h1 className="mt-4 text-4xl font-black tracking-tight text-balance sm:text-5xl lg:text-6xl">{company.name}</h1>
            <p className="mt-4 text-lg font-semibold">{company.industry}</p>
          </div>
          <div className="brutal-border brutal-shadow-md grid h-32 place-items-center rounded-3xl bg-white p-6 sm:h-48 [&_img]:max-h-24 [&_img]:max-w-full [&_span]:text-2xl">
            <PartnerLogo {...company}/>
          </div>
        </header>
        <div className={company.roles.length ? "mt-10 grid items-start gap-6 md:grid-cols-[1.5fr_1fr]" : "mt-10"}>
          <section className="brutal-border brutal-shadow-md rounded-3xl bg-white p-6 sm:p-8">
            <h2 className="text-2xl font-black">Tentang perusahaan</h2>
            <p className="mt-4 leading-8 text-text-body">{company.description || company.name + " merupakan mitra industri program keahlian SIJA SMKN 26 Jakarta."}</p>
            {company.website && <a href={company.website} target="_blank" rel="noopener noreferrer"
              className="brutal-border brutal-shadow-sm mt-6 inline-flex items-center gap-3 rounded-xl bg-brand-orange px-4 py-3 font-bold hover:bg-brand-peach">
              Kunjungi situs <ArrowUpRight size={19}/>
            </a>}
          </section>
          {company.roles.length > 0 && (
            <section className="brutal-border brutal-shadow-md rounded-3xl bg-ink-navy p-6 text-white sm:p-8">
              <h2 className="flex items-center gap-3 text-xl font-black"><BriefcaseBusiness className="text-brand-peach"/> Posisi PKL</h2>
              <ul className="mt-5 flex flex-wrap gap-2">
                {company.roles.map(role => (
                  <li key={role} className="rounded-lg bg-surface-ice px-3 py-1.5 text-sm font-bold text-ink-navy">{role}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <h2 className="mt-14 text-3xl font-black">Mitra lainnya</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {related.map(p => <Link key={p.id} href={base + "/mitra/" + p.id} className="brutal-border brutal-shadow-sm flex items-center justify-between gap-3 rounded-2xl bg-white p-5 font-bold hover:bg-brand-peach">
            {p.name}<ArrowUpRight className="shrink-0"/>
          </Link>)}
        </div>
      </div>
    </main>
  );
}
