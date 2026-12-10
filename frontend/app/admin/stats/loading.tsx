import { Skeleton } from "@/components/ui/skeleton";

export default function AdminStatsLoading() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-44 rounded-xl lg:col-span-5" />
        <Skeleton className="h-44 rounded-xl lg:col-span-4" />
        <Skeleton className="h-44 rounded-xl lg:col-span-3" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-xl lg:col-span-8" />
        <Skeleton className="h-72 rounded-xl lg:col-span-4" />
      </div>
    </div>
  );
}
