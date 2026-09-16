"use client";

import { useState } from "react";
import { Trophy } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { getMostRead } from "@/lib/data/home";
import type { RankingItem } from "@/lib/types/content";

const PERIODS = [
  { id: "agora", label: "Agora" },
  { id: "24h", label: "24 horas" },
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
] as const;

type PeriodId = (typeof PERIODS)[number]["id"];

/**
 * MAIS LIDAS — ranking automático do analytics interno (seção 11).
 * Fase 15 conecta a API real; visualizações fraudulentas e refresh
 * repetitivo nunca contam como leitura legítima.
 */
export function MaisLidasSection() {
  const [period, setPeriod] = useState<PeriodId>("agora");
  const [items, setItems] = useState<RankingItem[]>([]);
  const [loading, setLoading] = useState(false);

  const selectPeriod = async (id: string) => {
    setPeriod(id as PeriodId);
    // Fase 15: substituir por chamada à API de analytics.
    setLoading(true);
    const result = await getMostRead(id as PeriodId);
    setItems(result.items);
    setLoading(false);
  };

  return (
    <section aria-labelledby="mais-lidas-titulo">
      <SectionHeading
        id="mais-lidas-titulo"
        eyebrow="Ranking"
        title="Mais lidas"
      />
      <Tabs
        tabs={PERIODS.map((p) => ({ id: p.id, label: p.label }))}
        activeId={period}
        onSelect={selectPeriod}
        ariaLabel="Período do ranking de mais lidas"
      />
      <div className="mt-3">
        {items.length > 0 ? (
          <ol>
            {items.map((item) => (
              <li key={item.article.id} className="flex items-start gap-3 py-2.5">
                <span className="w-6 shrink-0 text-right font-editorial text-lg font-bold text-primary">
                  {item.position}
                </span>
                <div>
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
                    {item.article.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-faint">
                    {item.article.category?.name} · {item.article.city?.name}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : loading ? (
          <EmptyState compact icon={Trophy} title="Calculando ranking..." />
        ) : (
          <EmptyState
            compact
            icon={Trophy}
            title="Ranking em preparação"
            description="As mais lidas serão calculadas pelo analytics interno do portal (Fase 15)."
          />
        )}
      </div>
    </section>
  );
}
