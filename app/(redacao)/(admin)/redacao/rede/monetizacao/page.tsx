import type { Metadata } from "next";
import { count } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  gamificationEvents,
  gamificationGoal,
  affiliateOpportunities,
  subscriptionPlans,
} from "@/lib/db/schema/monetization";
import { adOrders } from "@/lib/db/schema/business";

export const metadata: Metadata = { title: "Monetização — Rede Jornalística" };

export const dynamic = "force-dynamic";

/** E5 — Painel de monetização (indicadores REAIS do ambiente). */
export default async function MonetizacaoPage() {
  const db = getDb();
  const contagens = db
    ? {
        pedidosInsercao: Number((await db.select({ n: count() }).from(adOrders))[0]?.n ?? 0),
        eventosGamificacao: Number((await db.select({ n: count() }).from(gamificationEvents))[0]?.n ?? 0),
        metas: Number((await db.select({ n: count() }).from(gamificationGoal))[0]?.n ?? 0),
        oportunidades: Number((await db.select({ n: count() }).from(affiliateOpportunities))[0]?.n ?? 0),
        planos: Number((await db.select({ n: count() }).from(subscriptionPlans))[0]?.n ?? 0),
      }
    : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Monetização</h1>
        <p className="mt-1 text-sm text-ink-soft">
          ADS Network multi-tenant · Pedidos de Inserção · gamificação · afiliados 75/25 ·
          assinaturas (parâmetros de homologação — sem cobrança real).
        </p>
      </header>

      {contagens ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Pedidos de Inserção", contagens.pedidosInsercao],
            ["Eventos de gamificação", contagens.eventosGamificacao],
            ["Metas ativas", contagens.metas],
            ["Oportunidades de afiliados", contagens.oportunidades],
            ["Planos de assinatura", contagens.planos],
          ].map(([label, valor]) => (
            <div key={label} className="rounded-xl border border-line bg-background p-4 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</p>
              <p className="mt-1 font-editorial text-2xl font-bold text-ink">{valor}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-line bg-background p-4 text-sm text-ink-soft">
          Banco de desenvolvimento indisponível — indicadores não carregados (estado vazio honesto).
        </p>
      )}

      <div className="rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="text-sm font-bold text-ink">Regras em vigor (homologação — configuráveis)</h2>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-ink-soft">
          <li>Gamificação: 12 compartilhamentos/dia · 12 convites/semana · bônus a cada 3 extras válidos.</li>
          <li>Afiliados: 3 oportunidades elegíveis para participantes + 1 para a plataforma (75%/25% de distribuição — não é divisão automática de dinheiro).</li>
          <li>Sem tráfego artificial, sem spam, sem contas falsas; antifraude por dedupe e limite horário.</li>
          <li>Publicidade sempre separada do editorial; campanhas vencidas nunca publicam.</li>
        </ul>
      </div>
    </div>
  );
}
