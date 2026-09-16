import type { Metadata } from "next";
import { Megaphone } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Anuncie" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Anuncie"
      description="Publicidade regional identificada com transparência — Conexão Ads."
      phase="Fase 14"
      icon={Megaphone}
    />
  );
}
