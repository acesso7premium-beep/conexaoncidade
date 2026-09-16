import type { Metadata } from "next";
import { Newspaper } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Sobre o portal" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Sobre o portal"
      description="Quem somos, nossa missão jornalística e princípios editoriais."
      phase="Fase 8"
      icon={Newspaper}
    />
  );
}
