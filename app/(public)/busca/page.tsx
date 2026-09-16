import type { Metadata } from "next";
import { Search } from "lucide-react";
import { SearchBox } from "@/components/ui/search-box";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Busca" };

/**
 * Busca — estrutura pronta; Fase 7 conecta PostgreSQL Full Text Search
 * (título, subtítulo, conteúdo, tags, cidade, bairro, categoria, autor e
 * tema) e Fase 16 adiciona busca semântica com IA ("Pergunte ao Conexão").
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-editorial text-2xl font-bold text-ink md:text-3xl">
        Busca
      </h1>
      <p className="mt-1 text-sm text-ink-soft">
        Pesquise em notícias, serviços e eventos do portal.
      </p>
      <SearchBox className="mt-6" initialQuery={query} autoFocus />

      {query ? (
        <div className="mt-8">
          <p className="mb-4 text-sm text-ink-soft">
            Resultados para <strong className="text-ink">“{query}”</strong>:
          </p>
          <EmptyState
            icon={Search}
            title="Busca conectada na Fase 7"
            description="O motor de busca (PostgreSQL Full Text Search) será ativado na Fase 7; a busca semântica com IA chega na Fase 16."
          />
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState
            icon={Search}
            title="O que você procura?"
            description="Digite um assunto, cidade, serviço ou evento na busca acima."
          />
        </div>
      )}
    </div>
  );
}
