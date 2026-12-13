import { cn } from "@/lib/utils";

/** Esqueleto de carregamento — evita áreas vazias quando a API demora. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-lg bg-surface-strong", className)}
      {...props}
    />
  );
}

/** Bloco de card de notícia em carregamento. */
export function NewsCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <Skeleton className="aspect-[16/9] w-full" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
