export default function CourtListSkeleton() {
  return (
    <div role="status" aria-label="Đang tải danh sách sân" className="grid animate-pulse gap-6 lg:grid-cols-[260px_minmax(0,1fr)] motion-reduce:animate-none">
      <div className="h-12 rounded-2xl border border-border bg-muted lg:h-[29rem]" />
      <div>
        <div className="mb-5 h-10 w-44 rounded-xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-64 rounded-2xl border border-border bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
