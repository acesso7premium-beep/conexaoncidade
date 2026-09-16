import { cn } from "@/lib/utils";

export interface BrandIconProps {
  /** Ícone do pacote simple-icons (objeto { path }). */
  icon: { path: string };
  className?: string;
  title?: string;
}

/** Ícone de marca (redes sociais) — lucide v1 não traz ícones de marcas. */
export function BrandIcon({ icon, className, title }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn("size-4", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d={icon.path} />
    </svg>
  );
}
