import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { PagePlaceholder } from "@/components/pages/page-placeholder";

export const metadata: Metadata = { title: "Agenda da semana" };

export default function Page() {
  return (
    <PagePlaceholder
      title="Agenda da semana"
      description="Eventos de hoje, amanhã, fim de semana e esta semana, filtráveis por cidade e categoria."
      phase="Fase 11"
      icon={CalendarDays}
    />
  );
}
