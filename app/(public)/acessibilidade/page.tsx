import type { Metadata } from "next";
import { Accessibility } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Acessibilidade" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Acessibilidade"
      description="Recursos de acessibilidade do portal e compromisso com as diretrizes WCAG 2.2 AA."
      phase="Fase 1"
      icon={Accessibility}
    />
  );
}
