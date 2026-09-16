import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Política de Privacidade"
      description="Como tratamos seus dados, em conformidade com a LGPD."
      phase="Fase 10"
      icon={ShieldCheck}
    />
  );
}
