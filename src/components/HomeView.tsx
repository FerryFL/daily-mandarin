"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Database,
  PlusCircle,
  BookOpen,
  Layers,
  ChevronRight,
} from "lucide-react";
import { usePreferences } from "@/components/PreferencesProvider";
import { VideoCatalog } from "@/components/VideoCatalog";
import { RequestVideoModal } from "@/components/RequestVideoModal";
import type { MandarinVideo } from "@/types/mandarin";

interface HomeViewProps {
  configured: boolean;
  videos: MandarinVideo[];
  defaultSeries?: string | null;
  loadError: string | null;
}

export function HomeView({
  configured,
  videos,
  defaultSeries = null,
  loadError,
}: HomeViewProps) {
  const { hskVersion, lang, t } = usePreferences();
  const [requestOpen, setRequestOpen] = useState(false);
  const isEn = lang === "en";

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Sleek Editorial Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#262B3D] border border-stone-200/90 dark:border-[#343B54] p-6 sm:p-8 lg:p-10 shadow-sm">
        {/* Subtle decorative coral accent glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#FF5A5F]/10 dark:bg-[#FF5A5F]/15 blur-3xl"
        />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-[#FF5A5F] text-xs font-bold tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A5F]" />
            {isEn
              ? hskVersion === "3.0"
                ? "Contextual Mandarin · HSK 3.0 (1–9)"
                : "Contextual Mandarin · HSK 2.0 (1–6)"
              : hskVersion === "3.0"
                ? "Mandarin Kontekstual · HSK 3.0 (1–9)"
                : "Mandarin Kontekstual · HSK 2.0 (1–6)"}
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100 leading-[1.2]">
            {t.heroTitlePrefix}{" "}
            <span className="text-[#FF5A5F]">{t.heroTitleHighlight}</span>
          </h1>

          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed max-w-2xl">
            {t.heroSubtitle}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setRequestOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              Request Video / Drama
            </button>

            <Link
              href="/hsk"
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] hover:bg-stone-200/80 dark:hover:bg-[#30364D] border border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/50 text-stone-800 dark:text-stone-200 text-sm font-bold transition-colors"
            >
              <BookOpen className="w-4 h-4 text-[#FF5A5F]" />
              {isEn
                ? hskVersion === "3.0"
                  ? "HSK 1–9 Vocabulary"
                  : "HSK 1–6 Vocabulary"
                : hskVersion === "3.0"
                  ? "Kosakata HSK 1–9"
                  : "Kosakata HSK 1–6"}
              <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-[#FF5A5F] group-hover:translate-x-0.5 transition-all" />
            </Link>

            <Link
              href="/flashcards"
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] hover:bg-stone-200/80 dark:hover:bg-[#30364D] border border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/50 text-stone-800 dark:text-stone-200 text-sm font-bold transition-colors"
            >
              <Layers className="w-4 h-4 text-[#FF5A5F]" />
              {isEn ? "Flashcards" : "Flashcard"}
              <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-[#FF5A5F] group-hover:translate-x-0.5 transition-all" />
            </Link>
          </div>
        </div>
      </section>

      {!configured ? (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-6 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold">
            <Database className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            {t.dbNotConnectedTitle}
          </div>
          <p className="text-sm text-amber-900/80 dark:text-amber-200/80">
            {t.dbNotConnectedDesc}
          </p>
        </div>
      ) : loadError ? (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl p-6 text-sm text-rose-800 dark:text-rose-200">
          <p className="font-bold">{t.dbLoadErrorTitle}</p>
          <p className="mt-1 font-mono text-xs">{loadError}</p>
          <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
            {t.dbLoadErrorHint}
          </p>
        </div>
      ) : (
        <VideoCatalog
          videos={videos}
          defaultSeries={defaultSeries}
          onOpenRequest={() => setRequestOpen(true)}
        />
      )}

      <RequestVideoModal
        isOpen={requestOpen}
        onClose={() => setRequestOpen(false)}
      />
    </div>
  );
}
