import { MinhaCidadeBar } from "@/components/home/minha-cidade-bar";
import { getActiveCities } from "@/lib/data/cities";

/**
 * Wrapper server do Minha Cidade — a lista de cidades vem de UMA fonte
 * (banco, com fallback de configuração) e é entregue ao componente
 * cliente. Nenhum array de cidades duplicado (seção 15).
 */
export async function MinhaCidadeSection() {
  const cities = await getActiveCities();
  return <MinhaCidadeBar cities={cities} />;
}
