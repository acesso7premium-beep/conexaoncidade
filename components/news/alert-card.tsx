import { AlertCircle, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AlertCardProps {
  priority: "info" | "aviso" | "critico";
  title: string;
  description?: string;
  href?: string;
  className?: string;
}

const STYLES = {
  info: { container: "bg-info text-white", Icon: Info },
  aviso: { container: "bg-warning text-white", Icon: AlertCircle },
  critico: { container: "bg-danger text-white", Icon: TriangleAlert },
} as const;

/** Alerta Conexão — faixa de prioridade (seção 25). */
export function AlertCard({ priority, title, description, href, className }: AlertCardProps) {
  const { container, Icon } = STYLES[priority];
  const body = (
    <div className={cn("flex items-start gap-3 rounded-xl px-4 py-3", container, className)}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p className="text-sm font-bold">{title}</p>
        {description && <p className="mt-0.5 text-xs opacity-90">{description}</p>}
      </div>
    </div>
  );
  return href ? (
    <a
      href={href}
      className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {body}
    </a>
  ) : (
    body
  );
}
