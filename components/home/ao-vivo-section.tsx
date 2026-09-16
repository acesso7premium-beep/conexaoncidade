import Link from "next/link";
import { Radio } from "lucide-react";
import { LiveCard } from "@/components/news/live-card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { DataStatus, LiveUpdate } from "@/lib/types/content";

export interface AoVivoSectionProps {
  items: LiveUpdate[];
  status: DataStatus;
  message?: string;
}

/** Coluna AO VIVO — atualizações cronológicas do Conexão Agora (seção 6). */
export function AoVivoSection({ items, status, message }: AoVivoSectionProps) {
  return (
    <section
      aria-labelledby="ao-vivo-titulo"
      className="rounded-xl border border-primary/40 bg-background p-4 shadow-card"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="ao-vivo-titulo" className="flex items-center gap-2">
          <Badge variant="live" size="md" pulse>
            <Radio className="size-3.5" aria-hidden />
            Ao vivo
          </Badge>
        </h2>
        <Link
          href="/agora"
          className="text-xs font-semibold text-primary-dark hover:underline"
        >
          Ver todas as atualizações
        </Link>
      </div>

      {status === "ok" && items.length > 0 ? (
        <ol className="divide-y divide-line">
          {items.map((update) => (
            <LiveCard key={update.id} update={update} />
          ))}
        </ol>
      ) : (
        <EmptyState
          compact
          icon={Radio}
          title={message ?? "Sem atualizações no momento"}
          description={
            status === "error"
              ? "Não foi possível atualizar esta seção. Tente novamente em instantes."
              : "A redação publica aqui as últimas do Conexão Agora, minuto a minuto."
          }
        />
      )}
    </section>
  );
}
