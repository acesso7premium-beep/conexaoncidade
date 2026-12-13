import { Badge } from "@/components/ui/badge";
import type { ArticleStatus } from "@/lib/auth/permissions";

const STATUS_VARIANT: Record<ArticleStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  rascunho: "neutral",
  em_apuracao: "info",
  em_redacao: "info",
  em_revisao: "warning",
  aprovada: "success",
  agendada: "info",
  publicada: "success",
  atualizada: "success",
  arquivada: "neutral",
  // PRT 009 — ciclo editorial estendido
  republicada: "warning",
  restaurada: "warning",
  pausada: "neutral",
  encerrada: "neutral",
};

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  rascunho: "Rascunho",
  em_apuracao: "Em apuração",
  em_redacao: "Em redação",
  em_revisao: "Em revisão",
  aprovada: "Aprovada",
  agendada: "Agendada",
  publicada: "Publicada",
  atualizada: "Atualizada",
  arquivada: "Arquivada",
  // PRT 009
  republicada: "Republicada",
  restaurada: "Restaurada",
  pausada: "Pausada",
  encerrada: "Encerrada",
};

/** Selo do status editorial (workflow — seção 34). */
export function StatusBadge({ status }: { status: ArticleStatus }) {
  return <Badge variant={STATUS_VARIANT[status]} size="sm">{STATUS_LABELS[status]}</Badge>;
}
