import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import { getJobs } from "@/lib/data/directory";
import { getActiveCities } from "@/lib/data/cities";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { EmptyState } from "@/components/ui/empty-state";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { formatDatePtBR } from "@/lib/format";

export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: "Empregos",
  description:
    "Vagas de emprego na região metropolitana: empresa, cargo, cidade, salário e prazo.",
  path: "/empregos",
});

/** EMPREGOS (seções 29/46) — vagas estruturadas do banco + JobPosting. */
export default async function EmpregosPage({
  searchParams,
}: {
  searchParams: Promise<{ cidade?: string }>;
}) {
  const { cidade } = await searchParams;
  const [jobs, cities] = await Promise.all([getJobs(cidade), getActiveCities()]);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Início", path: "/" },
          { name: "Empregos", path: "/empregos" },
        ])}
      />
      {jobs.slice(0, 20).map((job) => (
        <JsonLd
          key={job.id}
          data={{
            "@context": "https://schema.org",
            "@type": "JobPosting",
            title: job.cargo,
            ...(job.description ? { description: job.description } : {}),
            hiringOrganization: { "@type": "Organization", name: job.empresa },
            ...(job.city
              ? {
                  jobLocation: {
                    "@type": "Place",
                    address: { "@type": "PostalAddress", addressLocality: job.city.name },
                  },
                }
              : {}),
            ...(job.deadline ? { validThrough: job.deadline } : {}),
            ...(job.url ? { url: job.url } : {}),
            ...(job.type ? { employmentType: job.type } : {}),
          }}
        />
      ))}

      <div className="mx-auto max-w-6xl">
        <Breadcrumb items={[{ label: "Início", href: "/" }, { label: "Empregos" }]} />

        <header className="mt-4 flex items-center gap-3">
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-dark"
          >
            <Briefcase className="size-6" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Oportunidades
            </p>
            <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
              Empregos na região
            </h1>
          </div>
        </header>

        <div className="mt-5 flex flex-wrap gap-2" aria-label="Filtrar por cidade">
          <Link
            href="/empregos"
            aria-current={!cidade ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-xs font-bold ${!cidade ? "bg-primary text-white" : "bg-surface text-ink-soft hover:bg-surface-strong"}`}
          >
            Todas
          </Link>
          {cities.map((city) => (
            <a
              key={city.slug}
              href={`/empregos?cidade=${city.slug}`}
              aria-current={cidade === city.slug ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                cidade === city.slug
                  ? "border-primary bg-primary-soft text-primary-dark"
                  : "border-line bg-background text-ink-soft hover:border-primary"
              }`}
            >
              {city.name}
            </a>
          ))}
        </div>

        {jobs.length > 0 ? (
          <div className="mt-6 space-y-4">
            {jobs.map((job) => (
              <article
                key={job.id}
                className="rounded-xl border border-line bg-background p-5 shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-editorial text-lg font-bold text-ink">{job.cargo}</h2>
                    <p className="mt-0.5 text-sm font-semibold text-ink-soft">
                      {job.empresa}
                      {job.city && <span> · {job.city.name}</span>}
                    </p>
                  </div>
                  {job.salary && (
                    <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-darker">
                      {job.salary}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {job.type && (
                    <span className="rounded-full bg-surface-strong px-2 py-0.5 font-semibold text-ink-soft">
                      {job.type}
                    </span>
                  )}
                  {job.modality && (
                    <span className="rounded-full bg-surface-strong px-2 py-0.5 font-semibold text-ink-soft">
                      {job.modality}
                    </span>
                  )}
                  {job.deadline && (
                    <span className="rounded-full bg-surface-strong px-2 py-0.5 font-semibold text-ink-soft">
                      Até {formatDatePtBR(job.deadline)}
                    </span>
                  )}
                </div>
                {job.description && (
                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-soft">
                    {job.description}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  {job.source && (
                    <p className="text-[11px] text-ink-faint">Fonte: {job.source}</p>
                  )}
                  {job.url && (
                    <Link
                      href={job.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-primary-dark hover:underline"
                    >
                      Ver vaga original ↗
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            icon={Briefcase}
            title="Nenhuma vaga com estes filtros"
            description="A redação publica aqui as oportunidades da região — volte em breve."
          />
        )}
      </div>
    </>
  );
}
