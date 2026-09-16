import type { Metadata } from "next";
import { Users } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Expediente" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Expediente"
      description="Equipe editorial, direção e contatos da redação."
      phase="Fase 8"
      icon={Users}
    />
  );
}
