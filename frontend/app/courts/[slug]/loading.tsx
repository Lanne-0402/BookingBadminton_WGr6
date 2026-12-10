export default function CourtDetailLoading() {
  return (
    <div role="status" aria-label="Đang tải chi tiết sân" className="animate-pulse bg-background motion-reduce:animate-none">
      <div className="border-b border-border bg-green-50 dark:bg-green-950/50">
        <div className="mx-auto max-w-7xl space-y-3 px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
          <div className="h-4 w-40 rounded-md bg-muted" />
          <div className="h-10 w-80 max-w-full rounded-xl bg-muted" />
          <div className="h-4 w-56 max-w-full rounded-md bg-muted" />
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl gap-7 px-4 pt-7 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8">
        <div className="space-y-4">
          <div className="aspect-[16/10] rounded-2xl border border-border bg-muted" />
          <div className="h-14 rounded-xl border border-border bg-muted" />
        </div>
        <div className="h-80 rounded-2xl border border-border bg-muted" />
      </div>
    </div>
  );
}
