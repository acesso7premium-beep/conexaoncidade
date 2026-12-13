import { Badge } from "@/components/ui/badge";
import { categoryColorOf } from "@/lib/editorial/category-colors";

/**
 * BADGE DE EDITORIA COM COR HOMOLOGADA (PRT 024 FASE F · F1)
 * =====================================================================
 * Aplica a paleta de editorias via `--category-color` quando a categoria
 * está homologada; fora da paleta, mantém o estilo atual (navy).
 *
 * Acessível por design: o NOME da editoria é sempre exibido por extenso
 * (a cor nunca é o único diferenciador) e o contraste fundo/texto é AA
 * em toda a paleta (texto branco sobre cores escuras homologadas).
 */
export interface CategoryBadgeProps {
  name: string;
  size?: "sm" | "md";
  /** Sobre imagens: mantém o badge translúcido padrão (contraste sobre foto). */
  overlay?: boolean;
}

export function CategoryBadge({ name, size = "sm", overlay = false }: CategoryBadgeProps) {
  const color = overlay ? null : categoryColorOf(name);
  return (
    <Badge
      variant={overlay ? "overlay" : "category"}
      size={size}
      {...(color
        ? {
            style: {
              "--category-color": color.background,
              backgroundColor: "var(--category-color)",
              color: color.foreground,
              borderColor: "transparent",
            } as React.CSSProperties,
          }
        : {})}
    >
      {name}
    </Badge>
  );
}
