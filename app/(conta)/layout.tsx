import Link from "next/link";

/** Layout da área Conexão ID — Fase 10 (login e /minha-conexao). */
export default function ContaLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <p className="font-editorial text-sm font-bold text-ink">
            CONEXÃO <span className="text-primary">ID</span>
          </p>
          <Link href="/" className="text-xs font-semibold text-ink-soft hover:text-primary-dark">
            ← Voltar ao portal
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
