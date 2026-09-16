import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SectionHeadingProps {
  /** Rótulo laranja acima do título ("Destaques", "Ranking"...). */
  eyebrow?: string;
  title: string;
  description?: string;
  link?: { href: string; label: string };
  className?: string;
  /** id do h2 para aria-labelledby da seção. */
  id?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  link,
  className,
  id,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 md:mb-6",
        className
      )}
    >
      <div>
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary md:text-xs">
            {eyebrow}
          </p>
        )}
        <h2
          id={id}
          className="font-editorial text-xl font-bold text-ink md:text-2xl"
        >
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-2xl text-xs text-ink-soft md:text-sm">
            {description}
          </p>
        )}
      </div>
      {link && (
        <Link
          href={link.href}
          className="group flex shrink-0 items-center gap-1 text-xs font-semibold text-primary-dark hover:underline md:text-sm"
        >
          {link.label}
          <ArrowRight
            className="size-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      )}
    </div>
  );
}
