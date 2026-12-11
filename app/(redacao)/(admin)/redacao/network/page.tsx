import type { Metadata } from "next";
import Link from "next/link";
import { centralIndicators } from "@/lib/network/central";
import { multitenantEnabled } from "@/lib/network/proxy-tenant";

export const metadata: Metadata = { title: "Central Conexão Network — Redação Conexão" };
export const dynamic = "force-dynamic";

/** CENTRAL CONEXÃO NETWORK (PRT 006) — dashboard com indicadores REAIS do banco. */
export default async function NetworkCentralPage() {
  const indicadores = await centralIndicators();

  const itens = [
    { href: "/redacao/network/tenants", label: "Tenants (franquias/portais)", valor: indicadores?.tenants ?? null },
    { href: "/redacao/network/territorios", label: "Territórios", valor: indicadores?.territories ?? null },
    { href: "/redacao/network/domains", label: "Domínios", valor: indicadores?.domains ?? null },
    { href: "/redacao/network/auditoria", label: "Eventos de auditoria", valor: indicadores?.eventosAuditoria ?? null },
    { href: "/redacao/rede", label: "Rede jornalística (veículos/releases)", valor: null },
  ];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Central Conexão Network</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Administração central do Ecossistema. Indicadores reais do banco de produção.
          {!multitenantEnabled() && (
            <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
              MULTITENANT_ENABLED=0 (central somente leitura)
            </span>
          )}
        </p>
      </header>

      <section aria-label="Indicadores gerais" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Tenants", valor: indicadores?.tenants },
          { label: "Territórios", valor: indicadores?.territories },
          { label: "Ativos digitais", valor: indicadores?.ativosDigitais },
          { label: "Distribuições", valor: indicadores?.distribuicoes },
          { label: "Domínios", valor: indicadores?.domains },
          { label: "Eventos de auditoria", valor: indicadores?.eventosAuditoria },
          { label: "Artigos", valor: indicadores?.artigos },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-line bg-surface p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{c.label}</p>
            <p className="mt-1 font-editorial text-2xl font-bold text-ink">{c.valor ?? "—"}</p>
          </div>
        ))}
      </section>

      <section aria-label="Módulos da central">
        <h2 className="font-editorial text-lg font-bold text-ink">Módulos</h2>
        <ul className="mt-2 grid gap-2 md:grid-cols-2">
          {itens.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink transition-colors hover:border-primary"
              >
                <span>{i.label}</span>
                {i.valor !== null && <span className="text-ink-soft">{i.valor}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-xs text-ink-faint">
        Regras: novos tenants entram em <strong>homologação</strong>; tenants ativos só podem ser
        suspensos pela Central (transições para ativo exigem revisão/operação autorizada). Toda
        escrita gera evento de auditoria.
      </p>
    </div>
  );
}
