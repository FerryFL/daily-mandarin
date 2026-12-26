"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LogIn,
  PenTool,
  Search,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { HskBadge } from "@/components/HskBadge";
import { HanziScratchpad } from "@/components/HanziScratchpad";
import { speakMandarin } from "@/lib/mandarin/tts";
import {
  formatHskLevelLabel,
  type CharBreakdown,
  type HskLevel,
} from "@/types/mandarin";

interface HskWordItem {
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string;
  hsk_level: HskLevel;
  chars: CharBreakdown[];
}

export default function HskStudyPage() {
  const { user } = useAuth();
  const { hskVersion, hskLevels, lang } = usePreferences();
  const isEn = lang === "en";
  const toast = useToast();

  const [selectedLevel, setSelectedLevel] = useState<HskLevel | "all">(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showPinyin, setShowPinyin] = useState(false);
  const [showMeaning, setShowMeaning] = useState(false);

  const [items, setItems] = useState<HskWordItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState<Record<HskLevel, number> | null>(null);
  const [loading, setLoading] = useState(true);

  // Selected card index for Practice Modal
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [bookmarkedWords, setBookmarkedWords] = useState<Set<string>>(new Set());
  const [bookmarkLoading, setBookmarkLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch user's bookmarked words
  useEffect(() => {
    if (!user) {
      setBookmarkedWords(new Set());
      return;
    }
    fetch("/api/bookmarks/words")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        if (Array.isArray(json.data)) {
          setBookmarkedWords(
            new Set(json.data.map((row: { hanzi: string }) => row.hanzi))
          );
        }
      })
      .catch(() => {});
  }, [user]);

  // Reset level 7 if user switches to HSK 2.0
  useEffect(() => {
    if (hskVersion === "2.0" && selectedLevel === 7) {
      setSelectedLevel(6);
      setPage(1);
    }
  }, [hskVersion, selectedLevel]);

  // Fetch HSK words page
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const effectiveLevel =
      hskVersion === "2.0" && selectedLevel === 7 ? 6 : selectedLevel;
    const params = new URLSearchParams({
      version: hskVersion,
      level: String(effectiveLevel),
      page: String(page),
      limit: "40",
    });
    if (debouncedSearch) params.set("q", debouncedSearch);

    fetch(`/api/hsk?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        setItems(Array.isArray(json.items) ? json.items : []);
        setTotal(Number(json.total) || 0);
        setTotalPages(Number(json.totalPages) || 1);
        if (json.counts) setCounts(json.counts);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hskVersion, selectedLevel, debouncedSearch, page]);

  const selectedWord = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  const speak = (text: string) => {
    speakMandarin(text, 0.9);
  };

  const handleToggleBookmark = useCallback(
    async (word: HskWordItem) => {
      if (!user) {
        toast.info(
          isEn
            ? "Sign in with Google first to save Bookmarks!"
            : "Masuk dengan Google dulu untuk menyimpan Bookmark ya!"
        );
        return;
      }
      setBookmarkLoading(true);
      const alreadySaved = bookmarkedWords.has(word.hanzi);

      try {
        if (alreadySaved) {
          const res = await fetch(
            `/api/bookmarks/words?hanzi=${encodeURIComponent(word.hanzi)}`,
            { method: "DELETE" }
          );
          if (res.ok) {
            setBookmarkedWords((prev) => {
              const next = new Set(prev);
              next.delete(word.hanzi);
              return next;
            });
            toast.success(
              isEn
                ? `"${word.hanzi}" removed from Bookmarks.`
                : `"${word.hanzi}" dihapus dari Bookmark.`
            );
          }
        } else {
          const res = await fetch("/api/bookmarks/words", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              hanzi: word.hanzi,
              pinyin: word.pinyin,
              meaning_id: word.meaning_id,
              meaning_en: word.meaning_en || null,
              hsk_level: word.hsk_level,
              chars: word.chars ?? [],
            }),
          });
          if (res.ok) {
            setBookmarkedWords((prev) => new Set(prev).add(word.hanzi));
            toast.success(
              isEn
                ? `"${word.hanzi}" saved to Bookmarks & Flashcards!`
                : `"${word.hanzi}" disimpan ke Bookmark & Flashcard!`
            );
          }
        }
      } finally {
        setBookmarkLoading(false);
      }
    },
    [user, bookmarkedWords, toast, isEn]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
              <BookOpen className="w-7 h-7 text-[#FF5A5F]" />
              {isEn
                ? hskVersion === "3.0"
                  ? "HSK 1–9 Vocabulary"
                  : "HSK 1–6 Vocabulary"
                : hskVersion === "3.0"
                  ? "Kosakata HSK 1–9"
                  : "Kosakata HSK 1–6"}
            </h1>
            <Link
              href="/setting"
              title={
                isEn
                  ? "Change HSK standard in Settings"
                  : "Ubah standar HSK di Pengaturan"
              }
              className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-950 transition-colors"
            >
              HSK {hskVersion === "3.0" ? "3.0 (2025)" : hskVersion}
            </Link>
          </div>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            Kenalan sama kosakata Mandarin.
          </p>
        </div>

        {!loading && (
          <span className="text-xs font-extrabold px-3 py-1.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300 self-start sm:self-auto">
            {isEn
              ? `Showing ${total.toLocaleString("en-US")} words`
              : `Menampilkan ${total.toLocaleString("id-ID")} kata`}
          </span>
        )}
      </div>

      {/* HSK Tabs + Toggles Row + Search Box Below */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedLevel("all");
                setPage(1);
              }}
              className={`px-3 py-2 rounded-2xl text-xs font-extrabold transition-all cursor-pointer border-b-3 active:border-b-0 active:translate-y-0.5 ${
                selectedLevel === "all"
                  ? "bg-[#FF5A5F] text-white border-rose-700"
                  : "bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 border-stone-200 dark:border-[#343B54] hover:bg-stone-200 dark:hover:bg-[#30364D]"
              }`}
            >
              {isEn ? "All" : "Semua"}
            </button>
            {hskLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setSelectedLevel(lvl);
                  setPage(1);
                }}
                className={`px-3 py-2 rounded-2xl text-xs font-extrabold transition-all cursor-pointer border-b-3 active:border-b-0 active:translate-y-0.5 ${
                  selectedLevel === lvl
                    ? "bg-[#FF5A5F] text-white border-rose-700 shadow-xs"
                    : "bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 border-stone-200 dark:border-[#343B54] hover:bg-stone-200 dark:hover:bg-[#30364D]"
                }`}
              >
                {formatHskLevelLabel(lvl)}
                {counts && (
                  <span className="opacity-75 text-[10px] ml-1">
                    ({counts[lvl]})
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Pinyin & Arti Toggles on the same row */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowPinyin((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 transition-colors cursor-pointer ${
                showPinyin
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
                  : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-500 dark:text-stone-400"
              }`}
            >
              {showPinyin ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              Pinyin
            </button>

            <button
              type="button"
              onClick={() => setShowMeaning((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 transition-colors cursor-pointer ${
                showMeaning
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
                  : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-500 dark:text-stone-400"
              }`}
            >
              {showMeaning ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              {isEn ? "Meaning" : "Arti"}
            </button>
          </div>
        </div>

        {/* Search Box on its own row underneath */}
        <div className="relative w-full">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              isEn
                ? "Search Hanzi, Pinyin, or meaning..."
                : "Cari Hanzi, Pinyin, atau arti..."
            }
            className="w-full pl-10 pr-3.5 py-2.5 text-sm font-medium rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F]"
          />
        </div>
      </div>

      {/* Word Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-36 bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-12 text-center space-y-2">
          <p className="font-extrabold text-stone-800 dark:text-stone-100">
            {isEn ? "No words found 😅" : "Kata tidak ditemukan 😅"}
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {isEn
              ? 'Try another keyword or select the "All" tab.'
              : 'Coba kata kunci lain atau pilih tab "Semua".'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {items.map((word, idx) => {
            const isSaved = bookmarkedWords.has(word.hanzi);
            return (
              <div
                key={`${word.hanzi}-${idx}`}
                onClick={() => setSelectedIdx(idx)}
                className={`group bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-b-4 p-4 shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-[#FF5A5F]/70 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isSaved
                    ? "border-[#FF5A5F]/50"
                    : "border-stone-200 dark:border-[#343B54]"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <HskBadge level={word.hsk_level} size="xs" />
                  <div className="flex items-center gap-1">
                    {isSaved && (
                      <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speak(word.hanzi);
                      }}
                      title={isEn ? "Listen" : "Dengarkan"}
                      className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-center py-2 space-y-1">
                  <div className="text-3xl sm:text-4xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font group-hover:text-[#FF5A5F] transition-colors">
                    {word.hanzi}
                  </div>
                  {showPinyin && (
                    <div className="text-xs sm:text-sm font-bold text-[#FF5A5F]">
                      {word.pinyin}
                    </div>
                  )}
                </div>

                {showMeaning ? (
                  <div className="pt-2 border-t border-stone-100 dark:border-[#343B54] flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-stone-600 dark:text-stone-300 line-clamp-1">
                      {isEn
                        ? word.meaning_en || word.meaning_id
                        : word.meaning_id}
                    </p>
                    <PenTool className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#FF5A5F] shrink-0" />
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <PenTool className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#FF5A5F]" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            {isEn ? "Previous" : "Sebelumnya"}
          </button>

          <span className="text-xs font-extrabold text-stone-600 dark:text-stone-300 tabular-nums">
            {isEn ? `Page ${page} / ${totalPages}` : `Halaman ${page} / ${totalPages}`}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] disabled:opacity-40 cursor-pointer"
          >
            {isEn ? "Next" : "Berikutnya"}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Attribution for HSK 3.0 (2025) open-source dataset */}
      {hskVersion === "3.0" && (
        <p className="text-center text-[11px] text-stone-400 dark:text-stone-500 pt-2">
          HSK 3.0 (2025) word data:{" "}
          <a
            href="https://hanzidrill.com/open-data"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[#FF5A5F] transition-colors"
          >
            hsk3-vocabulary
          </a>{" "}
          by Yujay (CC BY 4.0).
        </p>
      )}

      {/* Centered Word Practice Modal with Free Handwriting */}
      {selectedWord && selectedIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setSelectedIdx(null)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] flex flex-col bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 pb-4 border-b border-stone-200 dark:border-[#343B54] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-4xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font">
                    {selectedWord.hanzi}
                  </span>
                  <HskBadge level={selectedWord.hsk_level} size="md" />
                  <button
                    type="button"
                    onClick={() => speak(selectedWord.hanzi)}
                    title={isEn ? "Listen to pronunciation" : "Dengarkan pelafalan"}
                    className="p-2 rounded-full bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-1 text-lg font-bold text-[#FF5A5F]">
                  {selectedWord.pinyin}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIdx(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                  {isEn ? "Meaning" : "Arti"}
                </span>
                <p className="mt-1 text-base font-extrabold text-stone-900 dark:text-stone-100">
                  {isEn
                    ? selectedWord.meaning_en || selectedWord.meaning_id
                    : selectedWord.meaning_id}
                </p>
              </div>

              {selectedWord.chars.length > 1 && (
                <div className="pt-3 border-t border-stone-200 dark:border-[#343B54]">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 block mb-2">
                    {isEn
                      ? `Character Breakdown (${selectedWord.chars.length} chars)`
                      : `Bedah Karakter (${selectedWord.chars.length} huruf)`}
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {selectedWord.chars.map((ch, i) => (
                      <div
                        key={`${ch.char}-${i}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font w-8 text-center">
                            {ch.char}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-[#FF5A5F]">
                              {ch.pinyin}
                            </div>
                            <div className="text-xs text-stone-600 dark:text-stone-300">
                              {(isEn ? ch.meaning_en || ch.meaning_id : ch.meaning_id) || "-"}
                            </div>
                          </div>
                        </div>
                        <HskBadge level={ch.hsk_level} size="xs" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Free Handwriting Practice (Always Open) */}
              <div className="pt-3 border-t border-stone-200 dark:border-[#343B54] space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-700 dark:text-stone-200">
                  <PenTool className="w-3.5 h-3.5 text-[#FF5A5F]" />
                  {isEn
                    ? "Hanzi Writing Practice (Free Handwriting)"
                    : "Latihan Tulis Hanzi (Free Handwriting)"}
                </div>
                <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1E2230] border border-stone-200 dark:border-[#343B54]">
                  <HanziScratchpad hanzi={selectedWord.hanzi} size={210} />
                </div>
              </div>
            </div>

            {/* Footer: Prev/Next + Bookmark */}
            <div className="p-4 bg-[#F8F7F5] dark:bg-[#1D2130] border-t border-stone-200 dark:border-[#343B54] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={selectedIdx <= 0}
                onClick={() => setSelectedIdx((i) => (i !== null ? Math.max(0, i - 1) : null))}
                className="p-2.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer"
                title={isEn ? "Previous word" : "Kata sebelumnya"}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {user ? (
                <button
                  type="button"
                  disabled={bookmarkLoading}
                  onClick={() => handleToggleBookmark(selectedWord)}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border-b-4 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-60 ${
                    bookmarkedWords.has(selectedWord.hanzi)
                      ? "bg-amber-400 border-amber-600 text-stone-950"
                      : "bg-[#FF5A5F] border-rose-700 text-white hover:bg-rose-500"
                  }`}
                >
                  {bookmarkedWords.has(selectedWord.hanzi) ? (
                    <>
                      <BookmarkCheck className="w-4 h-4" />
                      {isEn ? "Saved" : "Tersimpan"}
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4" />
                      {isEn ? "Save Bookmark" : "Simpan Bookmark"}
                    </>
                  )}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold bg-[#FF5A5F] border-b-4 border-rose-700 text-white"
                >
                  <LogIn className="w-4 h-4" />
                  {isEn ? "Sign In to Save" : "Masuk untuk Simpan"}
                </Link>
              )}

              <button
                type="button"
                disabled={selectedIdx >= items.length - 1}
                onClick={() =>
                  setSelectedIdx((i) =>
                    i !== null ? Math.min(items.length - 1, i + 1) : null
                  )
                }
                className="p-2.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 disabled:opacity-40 cursor-pointer"
                title={isEn ? "Next word" : "Kata berikutnya"}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
