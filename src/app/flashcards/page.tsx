"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  LogIn,
  PenTool,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useGamification } from "@/components/GamificationProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { HskBadge } from "@/components/HskBadge";
import { HanziScratchpad } from "@/components/HanziScratchpad";
import { formatTime, getWordHskLevel } from "@/lib/mandarin/processor";
import { speakMandarin } from "@/lib/mandarin/tts";
import {
  formatHskLevelLabel,
  type CharBreakdown,
  type HskLevel,
  type MandarinWordBookmark,
} from "@/types/mandarin";

type Rating = "again" | "hard" | "good" | "easy";
type DeckSource = "bookmarks" | "hsk";

interface UnifiedCard {
  id: string;
  isBookmark: boolean;
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en?: string | null;
  hsk_level: HskLevel | null;
  chars?: CharBreakdown[];
  context_sentence?: string | null;
  context_pinyin?: string | null;
  context_meaning_id?: string | null;
  video_id?: string | null;
  timestamp_seconds?: number | null;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function FlashcardsPage() {
  const { user, loading: authLoading } = useAuth();
  const { recordActivity } = useGamification();
  const { hskVersion, hskLevels, lang } = usePreferences();
  const isEn = lang === "en";
  const toast = useToast();
  const hskRangeLabel = hskVersion === "3.0" ? "HSK 1–9" : "HSK 1–6";
  const flashcardActivitySentRef = useRef(false);

  // Top-level deck source: Bookmarks vs HSK 1–6
  const [deckSource, setDeckSource] = useState<DeckSource>("bookmarks");

  // Bookmark deck states
  const [bookmarkWords, setBookmarkWords] = useState<MandarinWordBookmark[]>([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(true);
  const [bookmarkHskFilter, setBookmarkHskFilter] = useState<HskLevel | "all">(
    "all"
  );

  // HSK 1–6 deck states
  const [selectedHskLevel, setSelectedHskLevel] = useState<HskLevel>(1);
  const [hskDeckSize, setHskDeckSize] = useState<number>(20);
  const [hskCards, setHskCards] = useState<UnifiedCard[]>([]);
  const [hskLoading, setHskLoading] = useState(false);

  // Shared flashcard UI states
  const [showPinyinFront, setShowPinyinFront] = useState(false);
  const [queue, setQueue] = useState<UnifiedCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showWritePad, setShowWritePad] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingBookmark, setSavingBookmark] = useState(false);

  const [sessionStats, setSessionStats] = useState({
    reviewed: 0,
    mastered: 0,
    repeated: 0,
  });

  // Load user's bookmark words
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setBookmarkWords([]);
      setBookmarksLoading(false);
      return;
    }

    setBookmarksLoading(true);
    fetch("/api/bookmarks/words")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        if (Array.isArray(json.data)) {
          setBookmarkWords(json.data as MandarinWordBookmark[]);
        }
      })
      .finally(() => setBookmarksLoading(false));
  }, [user, authLoading]);

  const bookmarkedHanziSet = useMemo(
    () => new Set(bookmarkWords.map((w) => w.hanzi)),
    [bookmarkWords]
  );

  // Reset level 7 filters when switching to HSK 2.0
  useEffect(() => {
    if (hskVersion === "2.0") {
      if (selectedHskLevel === 7) setSelectedHskLevel(6);
      if (bookmarkHskFilter === 7) setBookmarkHskFilter("all");
    }
  }, [hskVersion, selectedHskLevel, bookmarkHskFilter]);

  // Fetch randomized HSK deck when in "hsk" mode
  const loadHskDeck = useCallback(
    async (level: HskLevel, count: number) => {
      setHskLoading(true);
      try {
        const effectiveLevel =
          hskVersion === "2.0" && level === 7 ? 6 : level;
        const res = await fetch(
          `/api/hsk?version=${hskVersion}&level=${effectiveLevel}&limit=${count}&random=true`
        );
        const json = await res.json();
        const items: UnifiedCard[] = (json.items ?? []).map(
          (w: {
            hanzi: string;
            pinyin: string;
            meaning_id: string;
            meaning_en?: string;
            hsk_level: HskLevel;
            chars?: CharBreakdown[];
          }) => ({
            id: `hsk-${w.hsk_level}-${w.hanzi}`,
            isBookmark: false,
            hanzi: w.hanzi,
            pinyin: w.pinyin,
            meaning_id: w.meaning_id,
            meaning_en: w.meaning_en ?? null,
            hsk_level: w.hsk_level,
            chars: w.chars ?? [],
          })
        );
        setHskCards(items);
        setQueue(items);
        setCurrentIndex(0);
        setIsFlipped(false);
        setShowWritePad(false);
        setSessionStats({ reviewed: 0, mastered: 0, repeated: 0 });
      } finally {
        setHskLoading(false);
      }
    },
    [hskVersion]
  );

  // Build Bookmark queue
  const buildBookmarkQueue = useCallback(
    (
      words: MandarinWordBookmark[],
      hsk: HskLevel | "all",
      doShuffle = false
    ) => {
      const resolved = words.map((w) => ({
        ...w,
        hsk_level: getWordHskLevel(w.hanzi, hskVersion, w.hsk_level),
      }));
      let filtered = resolved.filter((w) => {
        if (hsk !== "all" && w.hsk_level !== hsk) return false;
        return true;
      });
      if (doShuffle) filtered = shuffleArray(filtered);

      const mapped: UnifiedCard[] = filtered.map((w) => ({
        id: w.id,
        isBookmark: true,
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        meaning_id: w.meaning_id,
        meaning_en: w.meaning_en,
        hsk_level: w.hsk_level,
        chars: w.chars,
        context_sentence: w.context_sentence,
        context_pinyin: w.context_pinyin,
        context_meaning_id: w.context_meaning_id,
        video_id: w.video_id,
        timestamp_seconds: w.timestamp_seconds,
      }));

      setQueue(mapped);
      setCurrentIndex(0);
      setIsFlipped(false);
      setShowWritePad(false);
      setSessionStats({ reviewed: 0, mastered: 0, repeated: 0 });
    },
    [hskVersion]
  );

  // Sync queue when switching source or filters
  useEffect(() => {
    if (deckSource === "bookmarks") {
      buildBookmarkQueue(bookmarkWords, bookmarkHskFilter, false);
    } else {
      loadHskDeck(selectedHskLevel, hskDeckSize);
    }
  }, [
    deckSource,
    bookmarkWords,
    bookmarkHskFilter,
    selectedHskLevel,
    hskDeckSize,
    buildBookmarkQueue,
    loadHskDeck,
  ]);

  const currentCard = queue[currentIndex] ?? null;
  const isFinished = queue.length > 0 && currentIndex >= queue.length;

  const speak = (text: string) => {
    speakMandarin(text, 0.9);
  };

  const handleSaveHskToBookmark = async (card: UnifiedCard) => {
    if (!user) {
      toast.info(
        isEn
          ? "Sign in with Google first to save to Bookmarks!"
          : "Masuk dengan Google dulu untuk menyimpan ke Bookmark!"
      );
      return;
    }
    setSavingBookmark(true);
    try {
      const res = await fetch("/api/bookmarks/words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hanzi: card.hanzi,
          pinyin: card.pinyin,
          meaning_id: card.meaning_id,
          meaning_en: card.meaning_en ?? null,
          hsk_level: card.hsk_level,
          chars: card.chars ?? [],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setBookmarkWords((prev) => {
            const exists = prev.some((w) => w.hanzi === card.hanzi);
            return exists ? prev : [json.data, ...prev];
          });
        }
        toast.success(
          isEn
            ? `"${card.hanzi}" saved to Bookmarks!`
            : `"${card.hanzi}" disimpan ke Bookmark!`
        );
        recordActivity("bookmark", { hanzi: card.hanzi, source: "flashcard" });
      }
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleRate = useCallback(
    async (rating: Rating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);

      // Persist SRS review to DB when studying Bookmark deck
      if (currentCard.isBookmark) {
        try {
          const res = await fetch("/api/flashcards/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              bookmarkId: currentCard.id,
              rating,
            }),
          });

          if (res.ok) {
            const json = await res.json();
            if (json.data) {
              setBookmarkWords((prev) =>
                prev.map((w) => (w.id === currentCard.id ? json.data : w))
              );
            }
          }
        } catch {
          toast.error(
            isEn
              ? "Failed to save review progress."
              : "Gagal menyimpan progres review."
          );
        }
      }

      setSubmitting(false);

      setSessionStats((prev) => ({
        reviewed: prev.reviewed + 1,
        mastered:
          rating === "good" || rating === "easy"
            ? prev.mastered + 1
            : prev.mastered,
        repeated: rating === "again" ? prev.repeated + 1 : prev.repeated,
      }));

      if (rating === "again") {
        setQueue((prev) => [...prev, currentCard]);
      }

      setIsFlipped(false);
      setShowWritePad(false);
      setCurrentIndex((prev) => prev + 1);
    },
    [currentCard, submitting, toast, isEn]
  );

  // Trigger streak & daily gem reward once user reviews 5 cards or finishes a deck
  useEffect(() => {
    if (!user || flashcardActivitySentRef.current) return;
    if (sessionStats.reviewed >= 5 || (isFinished && sessionStats.reviewed > 0)) {
      flashcardActivitySentRef.current = true;
      recordActivity("flashcard", {
        reviewed: sessionStats.reviewed,
        deckSource,
      });
    }
  }, [user, sessionStats.reviewed, isFinished, deckSource, recordActivity]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!currentCard) return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped && !submitting) {
        if (e.key === "1") handleRate("again");
        else if (e.key === "2") handleRate("hard");
        else if (e.key === "3") handleRate("good");
        else if (e.key === "4") handleRate("easy");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, isFlipped, submitting, handleRate]);

  const progressPct =
    queue.length > 0 ? Math.min(100, (currentIndex / queue.length) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header + Full-Width 2-Source Switcher (Bookmark vs HSK 1-6) */}
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Layers className="w-6 h-6 text-[#FF5A5F]" />
            {isEn ? "Mandarin Flashcards" : "Flashcard Mandarin"}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            Flashcard mirip Anki
          </p>
        </div>

        {/* 2 Flashcard Sources (Full 100% Width) */}
        <div className="w-full grid grid-cols-2 p-1 rounded-2xl bg-stone-200/70 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
          <button
            type="button"
            onClick={() => setDeckSource("bookmarks")}
            className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              deckSource === "bookmarks"
                ? "bg-[#FF5A5F] text-white shadow-xs"
                : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            <Bookmark className="w-4 h-4" />
            {isEn ? "From Bookmarks" : "Dari Bookmark"}
          </button>
          <button
            type="button"
            onClick={() => setDeckSource("hsk")}
            className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              deckSource === "hsk"
                ? "bg-[#FF5A5F] text-white shadow-xs"
                : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            {isEn ? `${hskRangeLabel} Vocabulary` : `Kosakata ${hskRangeLabel}`}
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-3.5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {deckSource === "bookmarks" ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setBookmarkHskFilter("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                  bookmarkHskFilter === "all"
                    ? "bg-[#FF5A5F] text-white"
                    : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300"
                }`}
              >
                {isEn ? "All" : "Semua"}
              </button>
              {hskLevels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setBookmarkHskFilter(lvl)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    bookmarkHskFilter === lvl
                      ? "bg-[#FF5A5F] text-white"
                      : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300"
                  }`}
                >
                  {formatHskLevelLabel(lvl)}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              {hskLevels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedHskLevel(lvl)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    selectedHskLevel === lvl
                      ? "bg-[#FF5A5F] text-white shadow-xs"
                      : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
                  }`}
                >
                  {formatHskLevelLabel(lvl)}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            {deckSource === "hsk" && (
              <select
                value={hskDeckSize}
                onChange={(e) => setHskDeckSize(Number(e.target.value))}
                aria-label="Jumlah kartu"
                className="px-2.5 py-1.5 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 cursor-pointer"
              >
                <option value={10}>10 Kartu</option>
                <option value={20}>20 Kartu</option>
                <option value={30}>30 Kartu</option>
                <option value={50}>50 Kartu</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowPinyinFront((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                showPinyinFront
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
                  : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-500 dark:text-stone-400"
              }`}
            >
              {showPinyinFront ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              {isEn ? "Front Pinyin" : "Pinyin Depan"}
            </button>

            <button
              type="button"
              onClick={() => {
                if (deckSource === "bookmarks") {
                  buildBookmarkQueue(bookmarkWords, bookmarkHskFilter, true);
                } else {
                  loadHskDeck(selectedHskLevel, hskDeckSize);
                }
                toast.info(isEn ? "Shuffled a fresh deck!" : "Dek kartu baru diacak!");
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {isEn ? "Shuffle" : "Acak"}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {deckSource === "bookmarks" && (authLoading || bookmarksLoading) ? (
        <div className="h-80 bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] animate-pulse" />
      ) : deckSource === "hsk" && hskLoading ? (
        <div className="h-80 bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] animate-pulse" />
      ) : deckSource === "bookmarks" && !user ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] flex items-center justify-center mx-auto">
            <Bookmark className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
            {isEn ? "Sign In for Bookmark Flashcards" : "Masuk untuk Flashcard Bookmark"}
          </h2>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
            {isEn ? (
              <>
                Or try the <strong>{hskRangeLabel}</strong> tab above — practice right away without signing in!
              </>
            ) : (
              <>
                Atau langsung coba tab <strong>{hskRangeLabel}</strong> di atas — bisa langsung latihan tanpa login!
              </>
            )}
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold"
            >
              <LogIn className="w-4 h-4" />
              {isEn ? "Sign In with Google" : "Masuk dengan Google"}
            </Link>
            <button
              type="button"
              onClick={() => setDeckSource("hsk")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-sm font-extrabold cursor-pointer"
            >
              {isEn ? `Try ${hskRangeLabel} Flashcards →` : `Coba Flashcard ${hskRangeLabel} →`}
            </button>
          </div>
        </div>
      ) : queue.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-12 text-center space-y-3 shadow-xs">
          <CheckCircle2 className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
            {deckSource === "bookmarks" && bookmarkWords.length === 0
              ? "Belum ada kosakata di Bookmark"
              : "Tidak ada kartu di filter ini"}
          </h2>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {deckSource === "bookmarks" && bookmarkWords.length === 0
              ? `Simpan kosakata dari video atau langsung latihan pakai tab Flashcard ${hskRangeLabel}.`
              : `Coba ubah filter atau klik tab ${hskRangeLabel} untuk latihan tambahan.`}
          </p>
          <button
            type="button"
            onClick={() => setDeckSource("hsk")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-xs font-extrabold cursor-pointer"
          >
            Buka Flashcard {hskRangeLabel}
          </button>
        </div>
      ) : isFinished ? (
        /* Session Completed Screen */
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-8 sm:p-10 text-center space-y-5 shadow-md">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] flex items-center justify-center mx-auto">
            <Sparkles className="w-8 h-8 text-amber-400" />
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
              {isEn ? "Flashcard Session Complete! 🎉" : "Sesi Flashcard Selesai! 🎉"}
            </h2>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              {deckSource === "bookmarks"
                ? isEn
                  ? "Great job! Your spaced-repetition (SRS) review schedule has been updated."
                  : "Kerja bagus! Jadwal pengulangan otomatis (SRS) sudah diperbarui."
                : isEn
                ? `Awesome! You just completed ${hskCards.length} ${formatHskLevelLabel(selectedHskLevel)} cards.`
                : `Mantap! Kamu baru menyelesaikan ${hskCards.length} kartu ${formatHskLevelLabel(selectedHskLevel)}.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
            <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
              <div className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
                {sessionStats.reviewed}
              </div>
              <div className="text-[11px] font-bold text-stone-500">
                {isEn ? "Reviewed" : "Direview"}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
              <div className="text-2xl font-extrabold text-[#FF5A5F]">
                {sessionStats.mastered}
              </div>
              <div className="text-[11px] font-bold text-stone-500">
                {isEn ? "Good / Easy" : "Paham / Mudah"}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
              <div className="text-2xl font-extrabold text-amber-500">
                {sessionStats.repeated}
              </div>
              <div className="text-[11px] font-bold text-stone-500">
                {isEn ? "Repeated" : "Diulang"}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
            <button
              type="button"
              onClick={() =>
                deckSource === "bookmarks"
                  ? buildBookmarkQueue(bookmarkWords, bookmarkHskFilter, true)
                  : loadHskDeck(selectedHskLevel, hskDeckSize)
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {deckSource === "bookmarks"
                ? isEn
                  ? "Practice Again (Shuffled)"
                  : "Latihan Lagi (Acak)"
                : isEn
                ? "Draw New Card Set"
                : "Ambil Set Kartu Baru"}
            </button>
          </div>
        </div>
      ) : (
        currentCard && (
          <div className="space-y-4">
            {/* Progress Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-2.5 rounded-full bg-stone-200 dark:bg-[#262B3D] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FF5A5F] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 tabular-nums">
                {currentIndex + 1} / {queue.length}
              </span>
            </div>

            {/* Interactive Flashcard */}
            <div
              onClick={() => {
                if (!isFlipped) setIsFlipped(true);
              }}
              className={`bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] border-b-4 p-6 sm:p-8 shadow-md transition-all min-h-[320px] flex flex-col justify-between ${
                !isFlipped ? "cursor-pointer hover:border-[#FF5A5F]/70" : ""
              }`}
            >
              {/* Top Row */}
              <div className="flex items-center justify-between gap-2">
                <HskBadge level={currentCard.hsk_level} size="md" />
                <div className="flex items-center gap-1.5">
                  {!currentCard.isBookmark && (
                    <button
                      type="button"
                      disabled={savingBookmark || bookmarkedHanziSet.has(currentCard.hanzi)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveHskToBookmark(currentCard);
                      }}
                      title={isEn ? "Save this word to Bookmarks" : "Simpan kata ini ke Bookmark"}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        bookmarkedHanziSet.has(currentCard.hanzi)
                          ? "bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300"
                          : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-200 hover:text-[#FF5A5F]"
                      }`}
                    >
                      {bookmarkedHanziSet.has(currentCard.hanzi) ? (
                        <>
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          {isEn ? "Saved" : "Tersimpan"}
                        </>
                      ) : (
                        <>
                          <Bookmark className="w-3.5 h-3.5" />
                          {isEn ? "Save" : "Simpan"}
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speak(currentCard.hanzi);
                    }}
                    title={isEn ? "Listen to pronunciation" : "Dengarkan pelafalan"}
                    className="p-2 rounded-xl bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-200 hover:text-[#FF5A5F] cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFlipped((f) => !f);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] text-xs font-bold text-stone-600 dark:text-stone-300 hover:text-[#FF5A5F] cursor-pointer"
                  >
                    {isFlipped
                      ? isEn
                        ? "Show Front"
                        : "Lihat Depan"
                      : isEn
                      ? "Flip Card"
                      : "Balik Kartu"}
                  </button>
                </div>
              </div>

              {/* Card Body */}
              {!isFlipped ? (
                <div className="py-10 text-center space-y-3">
                  <div className="text-6xl sm:text-7xl font-black text-stone-900 dark:text-stone-100 hanzi-font tracking-wide">
                    {currentCard.hanzi}
                  </div>
                  {showPinyinFront && (
                    <p className="text-xl font-bold text-[#FF5A5F]">
                      {currentCard.pinyin}
                    </p>
                  )}
                  <p className="text-xs font-semibold text-stone-400 pt-4">
                    {isEn ? "Click the card or press " : "Klik kartu atau tekan "}
                    <kbd className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-[#1D2130] border border-stone-300 dark:border-[#343B54] text-[10px]">
                      {isEn ? "Space" : "Spasi"}
                    </kbd>
                    {isEn ? " to reveal meaning" : " untuk melihat arti"}
                  </p>
                </div>
              ) : (
                <div className="py-4 space-y-5">
                  <div className="text-center space-y-1">
                    <div className="text-4xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font">
                      {currentCard.hanzi}
                    </div>
                    <p className="text-lg font-bold text-[#FF5A5F]">
                      {currentCard.pinyin}
                    </p>
                    <p className="text-xl font-extrabold text-stone-800 dark:text-stone-100 pt-1">
                      {isEn
                        ? currentCard.meaning_en || currentCard.meaning_id
                        : currentCard.meaning_id}
                    </p>
                  </div>

                  {/* Video Context (for Bookmark cards) */}
                  {currentCard.context_sentence && (
                    <div className="p-4 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                          {isEn ? "Context from Video" : "Konteks dari Video"}
                        </span>
                        {currentCard.video_id && (
                          <Link
                            href={`/watch/${currentCard.video_id}${
                              currentCard.timestamp_seconds != null
                                ? `?t=${Math.floor(
                                    Number(currentCard.timestamp_seconds)
                                  )}`
                                : ""
                            }`}
                            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#FF5A5F] hover:underline"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            {isEn ? "Play" : "Putar"}{" "}
                            {currentCard.timestamp_seconds != null
                              ? formatTime(Number(currentCard.timestamp_seconds))
                              : ""}
                          </Link>
                        )}
                      </div>
                      <p className="text-base font-bold text-stone-900 dark:text-stone-100 hanzi-font">
                        {currentCard.context_sentence}
                      </p>
                      {currentCard.context_pinyin && (
                        <p className="text-xs text-stone-500 dark:text-stone-400">
                          {currentCard.context_pinyin}
                        </p>
                      )}
                      {currentCard.context_meaning_id &&
                        currentCard.context_meaning_id !== "-" && (
                          <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                            {currentCard.context_meaning_id}
                          </p>
                        )}
                    </div>
                  )}

                  {/* Quick Handwriting Pad */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowWritePad((v) => !v)}
                      className="w-full flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-extrabold border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <PenTool className="w-3.5 h-3.5 text-[#FF5A5F]" />
                        {isEn ? "Hanzi Writing Practice" : "Latihan Tulis Hanzi"}
                      </span>
                      <span className="text-[11px] opacity-75">
                        {showWritePad
                          ? isEn
                            ? "Close"
                            : "Tutup"
                          : isEn
                          ? "Open"
                          : "Buka"}
                      </span>
                    </button>
                    {showWritePad && (
                      <div className="mt-3 p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
                        <HanziScratchpad hanzi={currentCard.hanzi} size={190} />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Rating Buttons */}
              {isFlipped ? (
                <div className="pt-4 border-t border-stone-200 dark:border-[#343B54] grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRate("again")}
                    className="py-2.5 px-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-300 dark:border-rose-800 text-[#FF5A5F] text-xs font-extrabold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                  >
                    <div>{isEn ? "1 · Again" : "1 · Ulangi"}</div>
                    <div className="text-[10px] opacity-75 font-semibold">
                      {currentCard.isBookmark
                        ? isEn
                          ? "10 min"
                          : "10 menit"
                        : isEn
                        ? "Repeat in session"
                        : "Ulang di sesi"}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRate("hard")}
                    className="py-2.5 px-3 rounded-2xl bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-300 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-xs font-extrabold hover:border-stone-400 cursor-pointer disabled:opacity-50"
                  >
                    <div>{isEn ? "2 · Hard" : "2 · Sulit"}</div>
                    <div className="text-[10px] opacity-75 font-semibold">
                      {currentCard.isBookmark
                        ? isEn
                          ? "1 day"
                          : "1 hari"
                        : isEn
                        ? "Next"
                        : "Lanjut"}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRate("good")}
                    className="py-2.5 px-3 rounded-2xl bg-[#FF5A5F] border-b-4 border-rose-700 text-white text-xs font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
                  >
                    <div>{isEn ? "3 · Good" : "3 · Paham"}</div>
                    <div className="text-[10px] text-rose-100 font-semibold">
                      {currentCard.isBookmark
                        ? isEn
                          ? "3 days"
                          : "3 hari"
                        : isEn
                        ? "Next"
                        : "Lanjut"}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRate("easy")}
                    className="py-2.5 px-3 rounded-2xl bg-stone-900 dark:bg-white border-b-4 border-stone-950 dark:border-stone-300 text-white dark:text-stone-950 text-xs font-extrabold hover:opacity-90 active:border-b-0 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
                  >
                    <div>{isEn ? "4 · Easy" : "4 · Mudah"}</div>
                    <div className="text-[10px] opacity-75 font-semibold">
                      {currentCard.isBookmark
                        ? isEn
                          ? "7+ days"
                          : "7+ hari"
                        : isEn
                        ? "Next"
                        : "Lanjut"}
                    </div>
                  </button>
                </div>
              ) : (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFlipped(true);
                    }}
                    className="w-full py-3 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    {isEn ? "Show Answer" : "Tampilkan Jawaban"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
