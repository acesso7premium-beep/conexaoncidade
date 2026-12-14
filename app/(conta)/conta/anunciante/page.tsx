import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { panelEnabled, PANEL_PERMISSIONS, type AdvertiserRole } from "@/lib/comercial/panel";

export const metadata: Metadata = { title: "Central do Anunciante — Conexão na Cidade" };
export const dynamic = "force-dynamic";

/**
 * PRT 020 D01/D02 — CENTRAL DO ANUNCIANTE (G3).
 * DESATIVADA por padrão (política P18-DP05 aguardando aprovação
 * consolidada do proprietário). Quando aprovada, exibe a matriz RBAC
 * real e o vínculo organização↔Conexão ID passa a alimentar as listas
 * (onboarding = P19-C01, gate próprio). Nenhum dado inventado.
 */
export default async function AnunciantePage() {
  const enabled = panelEnabled(process.env.COMMERCIAL_PANEL_ENABLED);

  if (!enabled) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p role="status" className="mt-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          Módulo em implantação. A ativação depende da aprovação da política comercial
          P18-DP05 (painel e onboarding via Conexão ID). Enquanto isso, o catálogo e o
          orçamento públicos seguem disponíveis em{" "}
          <a href="/publicidade" className="font-bold text-primary underline">
            /publicidade
          </a>.
        </p>
      </main>
    );
  }

  const session = await getSession();
  if (!session) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Acesso restrito a organizações anunciantes.{" "}
          <a href="/login" className="font-bold text-primary underline">Entrar</a>
        </p>
      </main>
    );
  }

  const roles = Object.keys(PANEL_PERMISSIONS) as AdvertiserRole[];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-editorial text-2xl font-bold text-ink">Central do Anunciante</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Sessão ativa — RBAC server-side por papel da organização. Nenhuma elevação
        automática de usuários reais.
      </p>
      <section className="mt-5 overflow-x-auto rounded-xl border border-line bg-background p-4 shadow-card">
        <h2 className="font-bold text-ink">Matriz de permissões (papéis propostos)</h2>
        <table className="mt-2 w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-line text-[10px] uppercase tracking-wide text-ink-faint">
              <th className="px-2 py-1.5 font-bold">Papel</th>
              <th className="px-2 py-1.5 font-bold">Permissões</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {roles.map((r) => (
              <tr key={r}>
                <td className="px-2 py-1.5 font-bold text-ink">{r}</td>
                <td className="px-2 py-1.5 text-ink-soft">{PANEL_PERMISSIONS[r].join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[10px] text-ink-faint">
          Listas de campanhas/propostas/reservas serão vinculadas à organização após o
          onboarding Conexão ID (P19-C01) — não exibimos dados inventados antes disso.
        </p>
      </section>
    </main>
  );
}
