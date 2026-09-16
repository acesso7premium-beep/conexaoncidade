import { Ambulance, Flame, Shield, TriangleAlert, type LucideIcon } from "lucide-react";
import { SectionHeading } from "@/components/ui/section-heading";
import { utilityPhones } from "@/lib/config";

const UTILITY_ICONS: Record<string, LucideIcon> = {
  Ambulance,
  Shield,
  Flame,
  TriangleAlert,
};

/**
 * UTILIDADE PÚBLICA — telefones de emergência (seção 27).
 * Administrável por cidade na Fase 11 (hospitais, UPAs, UBSs,
 * delegacias, CRAS e serviços municipais).
 */
export function UtilidadeSection() {
  return (
    <section aria-labelledby="utilidade-titulo">
      <SectionHeading
        id="utilidade-titulo"
        eyebrow="Utilidade pública"
        title="Telefones úteis"
        description="Emergências e serviços essenciais — atendimento gratuito, 24 horas."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {utilityPhones.map((item) => {
          const Icon = UTILITY_ICONS[item.icon] ?? Shield;
          return (
            <a
              key={item.phone}
              href={`tel:${item.phone}`}
              className="group flex items-center gap-3 rounded-xl border border-line bg-background p-4 shadow-card transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-dark transition-colors group-hover:bg-primary group-hover:text-white"
              >
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block font-editorial text-lg font-bold tabular-nums text-ink group-hover:text-primary-dark">
                  {item.phone}
                </span>
                <span className="block text-xs text-ink-soft">{item.name}</span>
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}
