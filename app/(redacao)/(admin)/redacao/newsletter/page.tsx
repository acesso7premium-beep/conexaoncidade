import { Metadata } from "next";
import { guardAdminApi } from "@/lib/auth/route-guard";
import { canManageTaxonomy } from "@/lib/auth/permissions";
import { getDb } from "@/lib/db";
import { newsletterSubscribers } from "@/lib/db/schema/community";
import { newsletterStats } from "@/lib/network/newsletter";
import { desc } from "drizzle-orm";

export const metadata: Metadata = { title: "Newsletter — Administração" };

/** O13 — painel administrativo da newsletter (inscritos, estados, auditoria básica). */
export default async function NewsletterAdminPage() {
  const { session } = await guardAdminApi();
  if (!session || !canManageTaxonomy(session.role)) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-xl font-bold text-ink">Acesso restrito</h1>
      </div>
    );
  }
  const db = getDb();
  if (!db) return <div className="mx-auto max-w-4xl px-4 py-8 text-ink">Banco indisponível.</div>;
  const stats = await newsletterStats();
  const recentes = await db
    .select()
    .from(newsletterSubscribers)
    .orderBy(desc(newsletterSubscribers.createdAt))
    .limit(50);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Newsletter — Administração</h1>
      <p className="mt-2 text-sm text-ink-soft">
        ativos {stats.ativos} · pendentes de confirmação {stats.pendentes} · descadastrados{" "}
        {stats.descadastrados} · total {stats.total}
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        Envio real: sandbox/gate — nenhum transporte ativado. E-mails não expostos integralmente aqui sem
        necessidade (mascarados na exibição).
      </p>
      <table className="mt-4 w-full text-xs">
        <thead>
          <tr className="text-left text-ink-soft">
            <th className="py-1">E-mail</th>
            <th>Cidade</th>
            <th>Status</th>
            <th>Confirmado em</th>
          </tr>
        </thead>
        <tbody>
          {recentes.map((s) => (
            <tr key={s.id} className="border-t border-line">
              <td className="py-1">
                {s.email.slice(0, 2)}•••@{s.email.split("@")[1] ?? ""}
              </td>
              <td>{s.city ?? "—"}</td>
              <td>{s.status}</td>
              <td>{s.consentAt?.toISOString().slice(0, 10) ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
