import type { Metadata } from "next";
import { getDb } from "@/lib/db";
import { advertisers } from "@/lib/db/schema/business";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, TextInput, TextArea } from "@/components/admin/field";

export const metadata: Metadata = { title: "Anunciantes — Conexão Ads" };
export const dynamic = "force-dynamic";

/** ANUNCIANTES (seção 34) — cadastro comercial. */
export default async function AnunciantesPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criado?: string }>;
}) {
  const { erro, criado } = await searchParams;
  const db = getDb();
  const rows = db ? await db.query.advertisers.findMany({ orderBy: [advertisers.name] }) : [];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Anunciantes</h1>
      {erro && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">{erro}</p>}
      {criado && <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">Anunciante cadastrado.</p>}

      <form method="post" action="/api/v1/admin/ads/anunciantes" className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card">
        <CsrfInput />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nome fantasia *" htmlFor="advertiser-name">
            <TextInput id="advertiser-name" name="name" required placeholder="Comércio Local Ltda" />
          </Field>
          <Field label="Razão social" htmlFor="advertiser-legal">
            <TextInput id="advertiser-legal" name="legal_name" />
          </Field>
          <Field label="Responsável" htmlFor="advertiser-contact">
            <TextInput id="advertiser-contact" name="contact" />
          </Field>
          <Field label="E-mail" htmlFor="advertiser-email">
            <TextInput id="advertiser-email" name="email" type="email" />
          </Field>
          <Field label="Telefone" htmlFor="advertiser-phone">
            <TextInput id="advertiser-phone" name="phone" />
          </Field>
          <Field label="WhatsApp" htmlFor="advertiser-whatsapp">
            <TextInput id="advertiser-whatsapp" name="whatsapp" />
          </Field>
          <Field label="Site" htmlFor="advertiser-website">
            <TextInput id="advertiser-website" name="website" inputMode="url" />
          </Field>
          <Field label="Cidade" htmlFor="advertiser-city">
            <TextInput id="advertiser-city" name="city" />
          </Field>
          <Field label="Observações" htmlFor="advertiser-notes" className="md:col-span-2">
            <TextArea id="advertiser-notes" name="notes" rows={2} />
          </Field>
        </div>
        <button type="submit" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark">
          Cadastrar anunciante
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-3 font-bold">Nome</th><th className="px-4 py-3 font-bold">Contato</th><th className="px-4 py-3 font-bold">Cidade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface/60">
                <td className="px-4 py-3 font-semibold text-ink">{row.name}</td>
                <td className="px-4 py-3 text-ink-soft">{row.contact ?? row.email ?? "—"}</td>
                <td className="px-4 py-3 text-ink-soft">{row.city ?? "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={3} className="px-4 py-10 text-center text-ink-faint">Nenhum anunciante ainda.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
