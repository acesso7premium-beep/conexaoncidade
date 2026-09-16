import type { Metadata } from "next";
import { Construction } from "lucide-react";

export interface ModulePlaceholderProps {
  module: string;
  phase: string;
  description: string;
}

export function ModulePlaceholder({ module, phase, description }: ModulePlaceholderProps) {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">{module}</h1>
      <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-background px-6 py-12 text-center shadow-card">
        <Construction className="size-8 text-ink-faint" aria-hidden />
        <p className="max-w-md text-sm leading-relaxed text-ink-soft">{description}</p>
        <span className="rounded-full bg-surface-strong px-3 py-1 text-xs font-bold text-ink-soft">
          Previsto na {phase}
        </span>
      </div>
    </div>
  );
}

export function moduleMetadata(title: string): Metadata {
  return { title: `${title} — Redação Conexão` };
}
