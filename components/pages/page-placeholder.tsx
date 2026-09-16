import Link from "next/link";
import { TriangleAlert, type LucideIcon } from "lucide-react";

export interface PagePlaceholderProps {
  title: string;
  description: string;
  phase: string;
  icon?: LucideIcon;
}

/**
 * Página em construção — usada pelas rotas das fases posteriores.
 * Mantém URLs estáveis desde o início (nenhum link navega para 404)
 * e é substituída pela implementação real de cada fase.
 */
export function PagePlaceholder({
  title,
  description,
  phase,
  icon: Icon = TriangleAlert,
}: PagePlaceholderProps) {
  return (
    <div className="mx-auto max-w-2xl">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-soft">
        <ol className="flex items-center gap-1">
          <li>
            <Link href="/" className="hover:text-primary-dark hover:underline">
              Início
            </Link>
          </li>
          <li aria-hidden>›</li>
          <li aria-current="page" className="font-semibold text-ink">
            {title}
          </li>
        </ol>
      </nav>
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface/60 px-6 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-dark">
          <Icon className="size-7" aria-hidden />
        </span>
        <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
          {title}
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-ink-soft">
          {description}
        </p>
        <span className="mt-2 rounded-full bg-surface-strong px-3 py-1 text-xs font-bold text-ink-soft">
          Previsto na {phase}
        </span>
        <Link
          href="/"
          className="mt-3 text-sm font-semibold text-primary-dark hover:underline"
        >
          ← Voltar para a página inicial
        </Link>
      </div>
    </div>
  );
}
