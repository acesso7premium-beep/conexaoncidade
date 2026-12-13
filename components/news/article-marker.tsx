import { Badge } from "@/components/ui/badge";
import { CategoryBadge } from "@/components/news/category-badge";
import { municipalColorOf } from "@/lib/editorial/municipal-colors";
import type { ArticleLite } from "@/lib/types/content";

/**
 * MARCADOR CIDADE|EDITORIA (PRT 019 · MÓDULO E)
 * =====================================================================
 * Padrão único para manchete, cards e feeds:
 *
 *   [CIDADE] [EDITORIA] [chapéu — quando distinto da editoria]
 *
 *   · CIDADE usa a cor municipal homologada (lib/editorial/
 *     municipal-colors.ts) quando cadastrada; caso contrário, o estilo
 *     neutro atual — NENHUMA cor é inventada.
 *   · EDITORIA = categoria da matéria (fallback: chapéu) — a lacuna
 *     "marcadores só com município, sem editoria" da PRT 019.
 *   · overlay=true para superfícies sobre imagens (manchete, cards
 *     overlay): badges translúcidos, preservando a identidade amarela.
 */
export function editoriaOf(article: Pick<ArticleLite, "chapeu" | "category">): string | null {
  return article.category?.name ?? article.chapeu ?? null;
}

export interface ArticleMarkerProps {
  article: Pick<ArticleLite, "chapeu" | "city" | "category">;
  overlay?: boolean;
  size?: "sm" | "md";
}

export function ArticleMarker({ article, overlay = false, size = "sm" }: ArticleMarkerProps) {
  const editoria = editoriaOf(article);
  const cityColor = municipalColorOf(article.city?.slug);
  const chapeuDistinto =
    article.chapeu && editoria && article.chapeu !== editoria ? article.chapeu : null;

  return (
    <span className="flex flex-wrap gap-1.5">
      {article.city && (
        <Badge
          variant={overlay ? "overlay" : "neutral"}
          size={size}
          {...(cityColor
            ? {
                style: {
                  backgroundColor: cityColor.background,
                  color: cityColor.foreground,
                  borderColor: "transparent",
                },
              }
            : {})}
        >
          {article.city.name}
        </Badge>
      )}
      {editoria && <CategoryBadge name={editoria} overlay={overlay} size={size} />}
      {chapeuDistinto && (
        <Badge variant={overlay ? "overlay" : "neutral"} size={size}>
          {chapeuDistinto}
        </Badge>
      )}
    </span>
  );
}
