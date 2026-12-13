import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { siteConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Entrar — Redação Conexão" };

/** Login da Redação — e-mail + senha (perfis com acesso à redação). */
export default async function RedacaoLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const session = await getSession();
  if (session) redirect("/redacao");
  const { erro } = await searchParams;

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="rounded-xl border border-line bg-background p-6 shadow-card md:p-8">
          <p className="font-editorial text-lg font-bold text-ink">
            REDAÇÃO <span className="text-primary">CONEXÃO</span>
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            Acesso restrito à equipe editorial do {siteConfig.name}.
          </p>

          {erro && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger"
            >
              {erro}
            </p>
          )}

          <form method="post" action="/api/v1/admin/auth/login" className="mt-5 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-bold uppercase tracking-wide text-ink-soft">
                E-mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="username"
                className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wide text-ink-soft">
                Senha
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className="mt-1 block w-full rounded-lg border border-line bg-background px-3 py-2 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-offset-1 focus:outline-primary"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Lock className="size-4" aria-hidden />
              Entrar na Redação
            </button>
          </form>

          <p className="mt-4 text-center text-[11px] text-ink-faint">
            <Link href="/" className="font-semibold text-primary-dark hover:underline">
              ← Voltar ao portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
