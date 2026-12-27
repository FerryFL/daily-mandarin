"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Moon,
  Scale,
  Settings,
  Shield,
  Sparkles,
  Sun,
} from "lucide-react";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import type { HskVersion } from "@/types/mandarin";

const HSK_OPTIONS: Array<{
  version: HskVersion;
  title: string;
  badge?: string;
  levelsLabel: string;
  wordCount: string;
  description: string;
}> = [
  {
    version: "3.0",
    title: "HSK 3.0 (2025)",
    badge: "Default",
    levelsLabel: "HSK 1–6 & 7–9",
    wordCount: "10.896 kata",
    description: "Silabus final 2025 resmi dengan 9 tingkat (HSK 1: 300 kata, HSK 2: 200 kata).",
  },
  {
    version: "2.0",
    title: "HSK 2.0",
    levelsLabel: "HSK 1–6",
    wordCount: "~4.991 kata",
    description: "Kurikulum klasik dengan 6 tingkat.",
  },
];

export default function SettingPage() {
  const { hskVersion, setHskVersion, theme, toggleTheme } = usePreferences();
  const toast = useToast();

  const handleSelectHsk = (version: HskVersion) => {
    if (version === hskVersion) return;
    setHskVersion(version);
    toast.success(`Standar HSK diubah ke HSK ${version}!`);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Beranda
        </Link>
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#FF5A5F]/15 text-[#FF5A5F] flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
              Pengaturan
            </h1>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              Atur standar HSK dan tampilan.
            </p>
          </div>
        </div>
      </div>

      {/* HSK Version Card */}
      <section className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#FF5A5F]" />
              <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
                Standar HSK
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Berlaku di semua halaman belajar.
            </p>
          </div>
          <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] border border-rose-200 dark:border-rose-900">
            Aktif: HSK {hskVersion}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {HSK_OPTIONS.map((opt) => {
            const active = hskVersion === opt.version;
            return (
              <button
                key={opt.version}
                type="button"
                onClick={() => handleSelectHsk(opt.version)}
                aria-pressed={active}
                className={`text-left p-4 rounded-2xl border-2 border-b-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? "bg-rose-50/70 dark:bg-rose-950/30 border-[#FF5A5F] shadow-xs"
                    : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/50"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                        {opt.title}
                      </span>
                      {opt.badge && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF5A5F] text-white">
                          <Sparkles className="w-2.5 h-2.5" />
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 transition-colors ${
                        active
                          ? "text-[#FF5A5F]"
                          : "text-stone-300 dark:text-stone-600"
                      }`}
                    />
                  </div>

                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {opt.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-stone-200/80 dark:border-[#343B54]">
                  <span className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-[#343B54]">
                    {opt.levelsLabel}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-white dark:bg-[#262B3D] text-stone-500 dark:text-stone-400 border border-stone-200 dark:border-[#343B54]">
                    {opt.wordCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Appearance Card */}
      <section className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
              Tema
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Mode gelap atau terang.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold bg-[#F8F7F5] dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-800 dark:text-stone-100 hover:border-[#FF5A5F]/60 transition-colors cursor-pointer shrink-0"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-4 h-4 text-amber-300" />
                Mode Gelap
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-stone-600" />
                Mode Terang
              </>
            )}
          </button>
        </div>
      </section>

      {/* Legal & Information Card */}
      <section className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 space-y-3 shadow-xs">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
            Informasi &amp; Legalitas
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            Kebijakan privasi, ketentuan layanan, dan prosedur hak cipta (DMCA).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            href="/privacy"
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/60 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FF5A5F]/12 text-[#FF5A5F] flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">
                  Kebijakan Privasi
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  Privacy Policy &amp; hapus akun
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
          </Link>

          <Link
            href="/dmca"
            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/60 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate">
                  Ketentuan &amp; DMCA
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  Hak cipta &amp; takedown notice
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
          </Link>
        </div>
      </section>
    </div>
  );
}
