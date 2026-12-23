export default function WatchVideoLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 animate-pulse">
      {/* Back + Title Header Skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-24 rounded-2xl bg-stone-200 dark:bg-[#262B3D]" />
          <div className="h-6 w-48 sm:w-72 rounded-xl bg-stone-200 dark:bg-[#262B3D]" />
        </div>
        <div className="h-9 w-28 rounded-2xl bg-stone-200 dark:bg-[#262B3D]" />
      </div>

      {/* Main 2-Column Layout Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Video Player + Active Caption */}
        <div className="lg:col-span-7 space-y-4">
          <div className="w-full aspect-video rounded-2xl bg-stone-900/90 dark:bg-[#1D2130] flex items-center justify-center">
            <div className="w-14 h-14 rounded-full border-4 border-stone-700 border-t-[#FF5A5F] animate-spin" />
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] p-5 space-y-3">
            <div className="h-7 w-2/3 mx-auto rounded-xl bg-stone-200 dark:bg-[#343B54]" />
            <div className="h-4 w-1/2 mx-auto rounded-lg bg-stone-200/80 dark:bg-[#343B54]/70" />
            <div className="h-4 w-3/5 mx-auto rounded-lg bg-stone-200/60 dark:bg-[#343B54]/50" />
          </div>
        </div>

        {/* Right: Sections + Transcript Skeleton */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-3xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-3">
            <div className="h-5 w-32 rounded-lg bg-stone-200 dark:bg-[#343B54]" />
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-stone-100 dark:bg-[#1D2130] space-y-2"
              >
                <div className="h-4 w-4/5 rounded bg-stone-200 dark:bg-[#343B54]" />
                <div className="h-3 w-3/5 rounded bg-stone-200/70 dark:bg-[#343B54]/70" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
