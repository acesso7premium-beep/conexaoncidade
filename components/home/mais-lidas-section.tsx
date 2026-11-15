"use client";

import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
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
 * Consulta /api/v1/most-read (Fase 15 conecta a agregação real);
 * visualizações fraudulentas e refresh repetitivo nunca contam
 * como leitura legítima.
 */
export function MaisLidasSection() {
  const [period, setPeriod] = useState<PeriodId>("agora");
  const [items, setItems] = useState<RankingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void selectPeriod("agora");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectPeriod = async (id: string) => {
    setPeriod(id as PeriodId);
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/most-read?periodo=${id}`);
      const data = (await response.json()) as {
        items?: RankingItem[];
        status?: string;
        message?: string;
      };
      setItems(data.items ?? []);
      setMessage(data.message ?? null);
    } catch {
      setItems([]);
      setMessage("Não foi possível atualizar esta seção.");
    } finally {
      setLoading(false);
    }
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
                <span className="w-6 shrink-0 text-right font-editorial text-lg font-bold text-cnc-red">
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
            title={message ?? "Ranking em preparação"}
            description="O ranking usa o analytics interno do portal e descarta visualizações repetidas."
          />
        )}
      </div>
    </section>
  );
}
