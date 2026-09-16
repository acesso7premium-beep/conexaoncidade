import { cn } from "@/lib/utils";

const variants = {
  category: "bg-navy text-white",
  /** Chapéu/cidade sobre imagens (texto branco com leve fundo). */
  overlay: "bg-black/60 text-white backdrop-blur-sm",
  neutral: "bg-surface-strong text-ink-soft",
  success: "bg-success/10 text-success dark:bg-success/20",
  warning: "bg-warning/10 text-warning dark:bg-warning/20",
  danger: "bg-danger/10 text-danger dark:bg-danger/20",
  info: "bg-info/10 text-info dark:bg-info/20",
  live: "bg-primary text-white",
} as const;

const sizes = {
  sm: "px-1.5 py-0.5 text-[10px]",
  md: "px-2 py-0.5 text-xs",
} as const;

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  /** Ponto pulsante — para badges "AO VIVO". */
  pulse?: boolean;
}

export function Badge({
  className,
  variant = "neutral",
  size = "md",
  pulse = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded font-bold uppercase tracking-wide",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {pulse && (
        <span className="relative flex size-1.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-white" />
        </span>
      )}
      {children}
    </span>
  );
}
