import type { Metadata } from "next";
import { Briefcase } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Empregos" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Empregos"
      description="Vagas estruturadas com empresa, cargo, cidade, salário, modalidade e prazo."
      phase="Fase 11"
      icon={Briefcase}
    />
  );
}
