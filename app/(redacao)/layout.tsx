import Link from "next/link";

/**
 * Layout da Redação Conexão (CMS) — sem cabeçalho/rodapé públicos.
 * Autenticação e RBAC chegam na Fase 8; enquanto isso a rota mostra
 * apenas o estado de preparação.
 */
export default function RedacaoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <p className="text-sm font-bold text-ink">
            REDAÇÃO <span className="text-primary">CONEXÃO</span>
          </p>
          <Link href="/" className="text-xs font-semibold text-ink-soft hover:text-primary-dark">
            ← Ver o portal
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
    </div>
  );
}
