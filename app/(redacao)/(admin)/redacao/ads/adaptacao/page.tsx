import { Metadata } from "next";
import { CsrfInput } from "@/components/admin/csrf-input";
import { CentralAdaptacao } from "./central-adaptacao";

export const metadata: Metadata = {
  title: "Central de Adaptação Gráfica — Anúncios",
  description:
    "Adaptação fiel de peças publicitárias para os formatos reais do Ecossistema Conexão — sem deformação, sem corte de informação.",
};

export default function AdaptacaoPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Central de Adaptação Gráfica</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Envie a peça original e gere adaptações fiéis (canvas com respiro na cor do fundo — nunca
        deforma, nunca corta informação). A publicação segue o fluxo normal de criativos, com
        aprovação humana.
      </p>
      <CsrfInput />
      <CentralAdaptacao />
    </div>
  );
}
