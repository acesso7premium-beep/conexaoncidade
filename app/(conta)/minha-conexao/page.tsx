import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Minha Conexão" };

/**
 * Conexão ID — Minha Cidade, bairros, assuntos, notícias salvas,
 * alertas, favoritos, newsletter e notificações (Fase 10).
 * Login por e-mail e Google; outros provedores depois.
 */
export default function Page() {
  return (
    <PagePlaceholder
      title="Conexão ID"
      description="Entre com e-mail ou Google para acompanhar sua cidade, bairros e assuntos; salvar notícias; receber alertas e newsletters."
      phase="Fase 10"
      icon={UserRound}
    />
  );
}
