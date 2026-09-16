import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Eleva sombra no hover (cards clicáveis envoltos em Link). */
  hoverable?: boolean;
  padding?: "none" | "md" | "lg";
}

/** Superfície padrão: fundo branco, borda sutil, cantos arredondados. */
export function Card({
  className,
  hoverable = false,
  padding = "none",
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-background shadow-card",
        hoverable &&
          "transition-shadow hover:shadow-card-hover hover:border-primary/40",
        padding === "md" && "p-4",
        padding === "lg" && "p-6",
        className
      )}
      {...props}
    />
  );
}
