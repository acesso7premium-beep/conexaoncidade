import { Metadata } from "next";
import { confirmNewsletter } from "@/lib/network/newsletter";
import { NewsletterForm } from "./newsletter-form";

export const metadata: Metadata = {
  title: "Newsletter — Conexão na Cidade",
  description: "Receba o melhor do seu município: notícias, oportunidades e novidades do Ecossistema Conexão.",
};

/** Confirmação por link (?confirmar=token) — double opt-in, validação server-side. */
export default async function NewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmar?: string }>;
}) {
  const params = await searchParams;
  let confirmado: boolean | null = null;
  if (params.confirmar) {
    confirmado = (await confirmNewsletter(params.confirmar)).ok;
  }
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold text-ink">Newsletter Conexão na Cidade</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Conteúdo municipal selecionado, oportunidades comerciais e novidades do Ecossistema Conexão. Você
        pode cancelar a inscrição a qualquer momento, sem burocracia.
      </p>
      {confirmado === true && (
        <p role="status" className="mt-4 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          Inscrição confirmada com sucesso. Bem-vindo(a)!
        </p>
      )}
      {confirmado === false && (
        <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Link de confirmação inválido ou já utilizado.
        </p>
      )}
      <NewsletterForm />
    </main>
  );
}
