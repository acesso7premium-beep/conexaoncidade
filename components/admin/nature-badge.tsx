import { Badge } from "@/components/ui/badge";
import type { EditorialNature } from "@/lib/editorial/classify-nature";
import { NATURE_LABELS } from "@/lib/editorial/classify-nature";

const NATURE_VARIANT: Record<EditorialNature, React.ComponentProps<typeof Badge>["variant"]> = {
  noticia_jornalistica: "success",
  publicacao_administrativa: "danger",
  oportunidade: "info",
  revisao_editorial: "warning",
};

/** Selo da natureza editorial (MÓDULO B) — visível na lista de notícias. */
export function NatureBadge({ nature }: { nature: EditorialNature | null | undefined }) {
  if (!nature) return <span className="text-ink-faint">—</span>;
  return <Badge variant={NATURE_VARIANT[nature]} size="sm">{NATURE_LABELS[nature]}</Badge>;
}
