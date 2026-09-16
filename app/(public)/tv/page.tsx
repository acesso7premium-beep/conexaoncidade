import type { Metadata } from "next";
import { MonitorPlay } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Conexão TV" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Conexão TV"
      description="Ao vivo, reportagens, entrevistas, coberturas, programas e vídeos curtos."
      phase="Fase 12"
      icon={MonitorPlay}
    />
  );
}
