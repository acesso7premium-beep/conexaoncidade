import type { Metadata } from "next";
import { listTerritories } from "@/lib/network/central";

export const metadata: Metadata = { title: "Territórios — Central Conexão Network" };
export const dynamic = "force-dynamic";

const LEVEL_LABEL: Record<string, string> = {
  pais: "País",
  estado: "Estado",
  regiao: "Região",
  microrregiao: "Microrregião",
  municipio: "Município",
  distrito: "Distrito",
  bairro: "Bairro",
  area: "Área",
};

export default async function TerritoriosPage() {
  const rows = await listTerritories();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-editorial text-2xl font-bold text-ink">Territórios</h1>
        <p className="mt-1 text-sm text-ink-soft">Cadastro territorial com códigos IBGE reais.</p>
      </header>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="px-4 py-2">Nome</th>
              <th className="px-4 py-2">Nível</th>
              <th className="px-4 py-2">IBGE</th>
              <th className="px-4 py-2">Slug</th>
              <th className="px-4 py-2">Ativo</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink-soft">
                  Nenhum território cadastrado.
                </td>
              </tr>
            )}
            {rows.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className="px-4 py-2 font-semibold text-ink">{t.name}</td>
                <td className="px-4 py-2 text-ink-soft">{LEVEL_LABEL[t.level] ?? t.level}</td>
                <td className="px-4 py-2 text-ink-soft">{t.ibgeCode ?? "—"}</td>
                <td className="px-4 py-2 text-ink-soft">{t.slug}</td>
                <td className="px-4 py-2 text-ink-soft">{t.active ? "Sim" : "Não"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
