import { cn } from "@/lib/utils";

export interface AdSlotProps {
  className?: string;
  label?: string;
}

/**
 * Espaço publicitário (Conexão Ads — Fase 14).
 * Renderiza um slot identificado como publicidade; nunca conteúdo fictício.
 * Quando a Fase 14 estiver ativa, este componente consulta o provider
 * de anúncios e renderiza o criativo real com rotulagem clara.
 */
export function AdSlot({ className, label = "Publicidade" }: AdSlotProps) {
  return (
    <aside
      aria-label={label}
      className={cn(
        "flex min-h-[90px] items-center justify-center rounded-lg border border-dashed border-line bg-surface px-4 text-center",
        className
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink-faint">
        {label}
      </p>
    </aside>
  );
}
