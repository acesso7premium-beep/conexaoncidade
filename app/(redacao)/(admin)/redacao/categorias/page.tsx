import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { CsrfInput } from "@/components/admin/csrf-input";
import { Field, TextInput, TextArea } from "@/components/admin/field";
import { getDb } from "@/lib/db";
import { categories } from "@/lib/db/schema/taxonomy";

export const metadata: Metadata = { title: "Categorias — Redação Conexão" };

export const dynamic = "force-dynamic";

/** Categorias/editorias — cadastro e listagem (menu administrável, seção 4). */
export default async function CategoriasPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criado?: string }>;
}) {
  const { erro, criado } = await searchParams;
  const db = getDb();
  const rows = db
    ? await db.query.categories.findMany({ orderBy: [asc(categories.position), asc(categories.name)] })
    : [];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-editorial text-2xl font-bold text-ink">Categorias</h1>

      {erro && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-semibold text-danger">
          {erro}
        </p>
      )}
      {criado && (
        <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          Autor cadastrado com sucesso.
        </p>
      )}

      <form
        method="post"
        action="/api/v1/admin/categories"
        className="mt-5 space-y-4 rounded-xl border border-line bg-background p-5 shadow-card"
      >
        <CsrfInput />
        <p className="text-sm font-bold text-ink">Cadastrar categoria</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nome" htmlFor="author-name">
            <TextInput id="category-name" name="name" required placeholder="Ex.: Mobilidade" />
          </Field>
          <Field label="Slug (URL)" htmlFor="author-slug" hint="/categoria/seu-slug — deixe vazio para gerar do nome.">
            <TextInput id="category-slug" name="slug" pattern="[a-z0-9-]*" placeholder="mobilidade" />
          </Field>
          <Field label="Descrição" htmlFor="category-description" className="md:col-span-2">
            <TextArea id="category-description" name="description" rows={2} placeholder="Cobertura de transporte, trânsito e obras da região." />
          </Field>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
        >
          Cadastrar categoria
        </button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-background shadow-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-4 py-3 font-bold">Nome</th>
              <th scope="col" className="px-4 py-3 font-bold">Slug</th>
              <th scope="col" className="px-4 py-3 font-bold">Descrição</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface/60">
                <td className="px-4 py-3 font-semibold text-ink">{row.name}</td>
                <td className="px-4 py-3 text-ink-soft">{row.slug}</td>
                <td className="px-4 py-3 text-ink-soft">{row.description ?? "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-ink-faint">
                  Nenhuma categoria cadastrada ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
