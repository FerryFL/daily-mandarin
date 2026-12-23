export default function HomeLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-pulse">
      {/* Hero Banner Skeleton */}
      <div className="rounded-3xl bg-stone-200/80 dark:bg-[#262B3D] h-44 sm:h-52 w-full" />

      {/* Filter Toolbar Skeleton */}
      <div className="rounded-2xl bg-stone-200/70 dark:bg-[#262B3D] h-14 w-full" />

      {/* Video Cards Grid Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl bg-white dark:bg-[#262B3D] border border-stone-200 dark:border-[#343B54] overflow-hidden"
          >
            <div className="aspect-video bg-stone-200 dark:bg-[#1D2130]" />
            <div className="p-4 space-y-2.5">
              <div className="h-4 w-3/4 rounded-lg bg-stone-200 dark:bg-[#343B54]" />
              <div className="h-3 w-1/2 rounded-lg bg-stone-200/80 dark:bg-[#343B54]/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
