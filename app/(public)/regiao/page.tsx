import type { Metadata } from "next";
import { MapPinned } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Região" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Região"
      description="Notícias de toda a região metropolitana em um só lugar."
      phase="Fase 6"
      icon={MapPinned}
    />
  );
}
