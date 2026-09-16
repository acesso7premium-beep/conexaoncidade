import type { Metadata } from "next";
import { Clock } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Últimas notícias" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Últimas notícias"
      description="Feed cronológico com horário, título, categoria e cidade de cada publicação."
      phase="Fase 4"
      icon={Clock}
    />
  );
}
