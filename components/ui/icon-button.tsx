import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obrigatório: botões somente com ícone precisam de nome acessível. */
  "aria-label": string;
  size?: "sm" | "md" | "lg";
  variant?: "ghost" | "solid" | "outline";
}

const sizes = {
  sm: "size-8",
  md: "size-10",
  lg: "size-12",
} as const;

const variants = {
  ghost: "text-ink-soft hover:bg-surface hover:text-ink",
  solid: "bg-primary text-white hover:bg-primary-dark",
  outline:
    "border border-line bg-background text-ink hover:border-primary hover:text-primary-dark",
} as const;

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { className, size = "md", variant = "ghost", children, ...props },
    ref
  ) {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-full transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          "disabled:pointer-events-none disabled:opacity-50",
          sizes[size],
          variants[variant],
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
