import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { listUserAssets } from "@/lib/network/provisioning";
import { AssetCard } from "@/components/network/asset-card";

export const metadata: Metadata = { title: "Meus ativos digitais — Conexão na Cidade" };

export const dynamic = "force-dynamic";

/**
 * D3 — Painel do participante: os 4 ativos digitais.
 * Mostra SOMENTE os ativos do próprio usuário (sessão).
 */
export default async function MeusAtivosPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const assets = await listUserAssets(session.userId);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <header className="mb-6">
        <h1 className="font-editorial text-3xl font-bold text-ink">Meus ativos digitais</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Um cadastro, quatro sites: miniportal de notícias, Achadinhos, Vejaí e blog de
          monetização. A identidade pública do miniportal é uma marca editorial independente —
          seu nome pessoal nunca aparece nela.
        </p>
      </header>

      {assets.length === 0 ? (
        <p className="rounded-xl border border-line bg-background p-6 text-sm text-ink-soft">
          Nenhum ativo provisionado ainda para sua conta (estado vazio honesto).
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {assets.map((a) => (
            <AssetCard
              key={String((a as { id: string }).id)}
              asset={a as {
                id: string;
                kind: string;
                name: string;
                slug: string;
                status: string;
                activatedAt: Date | null;
                publicIdentity: Record<string, unknown>;
              }}
            />
          ))}
        </div>
      )}
    </main>
  );
}
