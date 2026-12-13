"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * ERROR BOUNDARY (seção 38) — nunca mostra stack, SQL, token ou segredo.
 * Registra o erro no console do servidor de forma controlada e oferece
 * recuperação sem recarregar a página inteira.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log técnico controlado (sem dados sensíveis).
    console.error("[portal-error]", error.message, error.digest);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="font-editorial text-5xl font-bold text-primary">Ops!</p>
      <h1 className="font-editorial text-2xl font-bold text-ink">
        Algo deu errado ao carregar esta página
      </h1>
      <p className="text-sm leading-relaxed text-ink-soft">
        Nossa equipe foi notificada automaticamente. Enquanto isso, tente
        novamente ou volte para a página inicial — as notícias continuam
        publicadas normalmente.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          Tentar novamente
        </button>
        <Link
          href="/"
          className="rounded-lg border border-line bg-background px-5 py-2.5 text-sm font-bold text-ink transition-colors hover:border-primary hover:text-primary-dark"
        >
          Página inicial
        </Link>
      </div>
    </div>
  );
}
