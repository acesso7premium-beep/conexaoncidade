import { NewsCardSkeleton, Skeleton } from "@/components/ui/skeleton";

/** Carregamento da navegação pública — skeletons, sem CLS (seção 37). */
export default function PublicLoading() {
  return (
    <div className="space-y-10">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Skeleton className="aspect-[16/9] w-full rounded-xl md:aspect-[2/1]" />
          <div className="grid gap-4 sm:grid-cols-2">
            <NewsCardSkeleton />
            <NewsCardSkeleton />
          </div>
        </div>
        <div className="space-y-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
