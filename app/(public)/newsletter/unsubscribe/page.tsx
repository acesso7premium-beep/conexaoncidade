import type { Metadata } from "next";
import Link from "next/link";
import { unsubscribeByToken } from "@/lib/newsletter/newsletter";
import { siteConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Cancelar inscrição" };

export const dynamic = "force-dynamic";

/** Página pública de unsubscribe — token por inscrição (seção 45). */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = token
    ? await unsubscribeByToken(token)
    : { ok: false, message: "Link inválido — falta o token de cancelamento." };

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-3 text-center">
      <h1 className="font-editorial text-2xl font-bold text-ink">
        {result.ok ? "Inscrição cancelada" : "Não foi possível cancelar"}
      </h1>
      <p className="text-sm leading-relaxed text-ink-soft">{result.message}</p>
      <Link
        href="/"
        className="mt-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
      >
        Voltar ao {siteConfig.name}
      </Link>
    </div>
  );
}
