import Link from "next/link";
import {
  BookOpen,
  Briefcase,
  CalendarDays,
  FileText,
  GraduationCap,
  HandCoins,
  HeartPulse,
  ScrollText,
  TrafficCone,
  type LucideIcon,
} from "lucide-react";
import type { ServiceItem } from "@/lib/types/content";

const SERVICE_ICONS: Record<string, LucideIcon> = {
  Briefcase,
  ScrollText,
  HeartPulse,
  TrafficCone,
  GraduationCap,
  CalendarDays,
  FileText,
  HandCoins,
  BookOpen,
};

/** Card de serviço — ícone + nome, cadastrável pelo CMS. */
export function ServiceCard({ service }: { service: ServiceItem }) {
  const Icon = SERVICE_ICONS[service.icon] ?? FileText;
  return (
    <Link
      href={service.href}
      className="group flex flex-col items-center gap-2 rounded-xl border border-line bg-background p-4 text-center shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary-dark transition-colors group-hover:bg-primary group-hover:text-white md:size-12"
      >
        <Icon className="size-5 md:size-6" />
      </span>
      <span className="text-xs font-semibold leading-tight text-ink group-hover:text-primary-dark md:text-sm">
        {service.name}
      </span>
    </Link>
  );
}
