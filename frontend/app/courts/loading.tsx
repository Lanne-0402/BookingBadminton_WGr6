import CourtListSkeleton from "@/components/courts/CourtListSkeleton";

export default function CourtsLoading() {
  return (
    <div className="bg-background">
      <div aria-hidden="true" className="border-b border-border bg-green-50 dark:bg-green-950/50">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
          <div className="h-4 w-36 rounded-md bg-muted" />
          <div className="h-10 w-80 max-w-full rounded-xl bg-muted" />
          <div className="h-4 w-64 max-w-full rounded-md bg-muted" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-14 sm:px-6 sm:pt-8 lg:px-8">
        <CourtListSkeleton />
      </div>
    </div>
  );
}
