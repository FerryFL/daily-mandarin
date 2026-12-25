import {
  formatHskRangeLabel,
  HSK_COLORS,
  type HskLevel,
} from "@/types/mandarin";

export function HskBadge({
  level,
  maxLevel,
  size = "sm",
}: {
  level: HskLevel | null | undefined;
  maxLevel?: HskLevel | null | undefined;
  size?: "xs" | "sm" | "md";
}) {
  if (!level || !HSK_COLORS[level]) {
    return (
      <span className="inline-flex items-center rounded-full border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-bold px-2 py-0.5 text-[11px]">
        Non-HSK
      </span>
    );
  }

  const style = HSK_COLORS[level];
  const label = formatHskRangeLabel(level, maxLevel);
  const sizeClass =
    size === "xs"
      ? "px-1.5 py-0.5 text-[10px]"
      : size === "md"
      ? "px-2.5 py-1 text-xs"
      : "px-2 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center rounded-full border font-extrabold ${style.badge} ${sizeClass}`}
    >
      {label}
    </span>
  );
}
