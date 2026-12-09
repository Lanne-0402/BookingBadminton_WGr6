export default function RootLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-56 rounded-xl bg-green-100/80 dark:bg-green-950/60" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-slate-200/80 dark:bg-slate-800" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl border border-green-100 bg-white dark:border-green-950 dark:bg-[#0f1c15]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
