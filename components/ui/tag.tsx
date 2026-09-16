import Link from "next/link";
import { cn } from "@/lib/utils";

export interface TagProps {
  label: string;
  href?: string;
  selected?: boolean;
  className?: string;
}

/** Tag de assunto/cidade — chip clicável, com estado selecionado. */
export function Tag({ label, href, selected = false, className }: TagProps) {
  const classes = cn(
    "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
    selected
      ? "border-primary bg-primary text-white"
      : "border-line bg-background text-ink-soft hover:border-primary hover:text-primary-dark",
    className
  );

  if (href) {
    return (
      <Link href={href} className={classes} aria-pressed={selected || undefined}>
        {label}
      </Link>
    );
  }
  return (
    <span className={classes} aria-pressed={selected || undefined}>
      {label}
    </span>
  );
}
