"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HorizontalScrollStripProps {
  children: React.ReactNode;
  className?: string;
  scrollClassName?: string;
  fadeBgClass?: string;
  onOverflowChange?: (hasOverflow: boolean) => void;
}

export function HorizontalScrollStrip({
  children,
  className = "",
  scrollClassName = "",
  fadeBgClass = "from-white dark:from-[#262B3D]",
  onOverflowChange,
}: HorizontalScrollStripProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    onOverflowChange?.(el.scrollWidth > el.clientWidth + 4);
  }, [onOverflowChange]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();
    const rafId = window.requestAnimationFrame(updateScrollState);

    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateScrollState);
      ro.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, children]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <div
        ref={scrollRef}
        className={`overflow-x-auto no-scrollbar ${scrollClassName}`}
      >
        {children}
      </div>

      {canScrollLeft && (
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r ${fadeBgClass} to-transparent flex items-center justify-start`}
        >
          <button
            type="button"
            onClick={() => scrollByAmount(-220)}
            aria-label="Geser ke kiri"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 dark:bg-[#1D2130]/95 border border-stone-200 dark:border-[#3A415A] text-stone-600 dark:text-stone-200 hover:text-[#FF5A5F] hover:border-[#FF5A5F] shadow-sm flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      {canScrollRight && (
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l ${fadeBgClass} to-transparent flex items-center justify-end`}
        >
          <button
            type="button"
            onClick={() => scrollByAmount(220)}
            aria-label="Geser ke kanan"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 dark:bg-[#1D2130]/95 border border-stone-200 dark:border-[#3A415A] text-stone-600 dark:text-stone-200 hover:text-[#FF5A5F] hover:border-[#FF5A5F] shadow-sm flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
