"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Gem,
  Heart,
  Lock,
  LogIn,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useGamification } from "@/components/GamificationProvider";
import { useToast } from "@/components/ToastProvider";
import { CelebrationSplash } from "@/components/CelebrationSplash";
import { MandarinMascot } from "@/components/MandarinMascot";
import { HskBadge } from "@/components/HskBadge";
import {
  FILL_BLANK_STAGES,
  getStagesByHsk,
  type FillBlankOption,
  type FillBlankStage,
} from "@/lib/mandarin/fill-blank-data";
import {
  preloadMandarin,
  speakMandarin,
  stopMandarinAudio,
} from "@/lib/mandarin/tts";
import { playCorrectSfx, playWrongSfx } from "@/lib/mandarin/sfx";
import type { HskLevel } from "@/types/mandarin";

const HSK_LEVELS: HskLevel[] = [1, 2, 3, 4, 5, 6];
const MAX_HEARTS = 3;

interface ProgressItem {
  hsk_level: number;
  stage_number: number;
  best_score: number;
  total_questions: number;
  stars: number;
  completed: boolean;
  attempts: number;
}

interface CompletionResult {
  passed: boolean;
  score: number;
  total: number;
  stars: number;
  gemsEarned: number;
  isFirstClear: boolean;
  isPerfectBonus: boolean;
  streakIncremented: boolean;
  currentStreak: number | null;
  outOfHearts?: boolean;
}

function shuffleOptions(opts: FillBlankOption[]): FillBlankOption[] {
  const copy = [...opts];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getClientTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
  } catch {
    return "Asia/Jakarta";
  }
}

export default function PracticePage() {
  const { user, loading: authLoading } = useAuth();
  const { refresh: refreshGamification } = useGamification();
  const toast = useToast();

  // Map view state
  const [selectedHsk, setSelectedHsk] = useState<HskLevel>(1);
  const [progressMap, setProgressMap] = useState<Record<string, ProgressItem>>(
    {}
  );
  const [loadingProgress, setLoadingProgress] = useState(true);

  // Active quiz session state
  const [activeStage, setActiveStage] = useState<FillBlankStage | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [shuffledOptions, setShuffledOptions] = useState<FillBlankOption[]>([]);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [checkedState, setCheckedState] = useState<
    "idle" | "correct" | "wrong"
  >("idle");
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [score, setScore] = useState(0);
  const [showPinyin, setShowPinyin] = useState(true);
  const [savingResult, setSavingResult] = useState(false);
  const [result, setResult] = useState<CompletionResult | null>(null);

  // Fetch user progress
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setProgressMap({});
      setLoadingProgress(false);
      return;
    }

    setLoadingProgress(true);
    fetch("/api/fill-blank/progress", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        const next: Record<string, ProgressItem> = {};
        if (Array.isArray(json.data)) {
          for (const row of json.data as ProgressItem[]) {
            next[`${row.hsk_level}-${row.stage_number}`] = row;
          }
        }
        setProgressMap(next);
      })
      .catch(() => {})
      .finally(() => setLoadingProgress(false));
  }, [user, authLoading]);

  const stagesForHsk = useMemo(
    () => getStagesByHsk(selectedHsk),
    [selectedHsk]
  );

  const totalStats = useMemo(() => {
    let completed = 0;
    let stars = 0;
    const totalStages = FILL_BLANK_STAGES.length;
    for (const s of FILL_BLANK_STAGES) {
      const p = progressMap[`${s.hskLevel}-${s.stageNumber}`];
      if (p?.completed) completed += 1;
      stars += p?.stars ?? 0;
    }
    return { completed, totalStages, stars, maxStars: totalStages * 3 };
  }, [progressMap]);

  const isStageUnlocked = useCallback(
    (hsk: HskLevel, stageNum: number): boolean => {
      if (stageNum <= 1) return true;
      const prev = progressMap[`${hsk}-${stageNum - 1}`];
      return Boolean(prev?.completed);
    },
    [progressMap]
  );

  const speak = (text: string) => {
    speakMandarin(text, 0.95);
  };

  const startStage = useCallback((stage: FillBlankStage) => {
    setActiveStage(stage);
    setQuestionIdx(0);
    setShuffledOptions(shuffleOptions(stage.questions[0].options));
    setSelectedOption(null);
    setCheckedState("idle");
    setHearts(MAX_HEARTS);
    setScore(0);
    setResult(null);
    setSavingResult(false);
  }, []);

  const exitStage = () => {
    stopMandarinAudio();
    setActiveStage(null);
    setResult(null);
  };

  const currentQuestion = activeStage?.questions[questionIdx] ?? null;

  // Auto-play voiceover when each question loads + preload current options & next question
  useEffect(() => {
    if (!currentQuestion || result) return;

    // Auto-play the current sentence immediately
    speakMandarin(currentQuestion.fullSentence, 0.95);

    // Preload all 4 options + next question's sentence for 0ms delay on click/next
    const nextQ = activeStage?.questions[questionIdx + 1];
    preloadMandarin(
      [
        ...currentQuestion.options.map((o) => o.hanzi),
        ...(nextQ ? [nextQ.fullSentence] : []),
      ],
      0.95
    );
  }, [currentQuestion, result, activeStage, questionIdx]);

  const finishStage = useCallback(
    async (
      stage: FillBlankStage,
      finalScore: number,
      outOfHearts = false
    ) => {
      const total = stage.questions.length;
      const ratio = total > 0 ? finalScore / total : 0;
      const passed = !outOfHearts && ratio >= 0.6;
      const computedStars = !passed
        ? 0
        : finalScore === total
        ? 3
        : ratio >= 0.8
        ? 2
        : 1;

      if (!user) {
        setResult({
          passed,
          score: finalScore,
          total,
          stars: computedStars,
          gemsEarned: 0,
          isFirstClear: false,
          isPerfectBonus: false,
          streakIncremented: false,
          currentStreak: null,
          outOfHearts,
        });
        return;
      }

      setSavingResult(true);
      try {
        const res = await fetch("/api/fill-blank/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hskLevel: stage.hskLevel,
            stageNumber: stage.stageNumber,
            score: outOfHearts ? 0 : finalScore,
            timezone: getClientTimezone(),
          }),
        });

        const json = await res.json();
        if (res.ok) {
          if (json.progress) {
            const p = json.progress as ProgressItem;
            setProgressMap((prev) => ({
              ...prev,
              [`${p.hsk_level}-${p.stage_number}`]: p,
            }));
          }

          if (json.passed) {
            await refreshGamification();
            const gemsEarned = Number(json.gemsEarned) || 0;
            const streakInc = Boolean(json.delta?.streakIncremented);
            const curStreak = json.gamification?.current_streak ?? null;
            if (streakInc && gemsEarned > 0) {
              toast.success(
                `🔥 Streak ${curStreak} hari! (+${gemsEarned} Gems 💎)`
              );
            } else if (gemsEarned > 0) {
              toast.success(`💎 +${gemsEarned} Gems didapat!`);
            }
          }

          setResult({
            passed: Boolean(json.passed),
            score: finalScore,
            total,
            stars: Number(json.stars) || 0,
            gemsEarned: Number(json.gemsEarned) || 0,
            isFirstClear: Boolean(json.isFirstClear),
            isPerfectBonus: Boolean(json.isPerfectBonus),
            streakIncremented: Boolean(json.delta?.streakIncremented),
            currentStreak: json.gamification?.current_streak ?? null,
            outOfHearts,
          });
        } else {
          setResult({
            passed,
            score: finalScore,
            total,
            stars: computedStars,
            gemsEarned: 0,
            isFirstClear: false,
            isPerfectBonus: false,
            streakIncremented: false,
            currentStreak: null,
            outOfHearts,
          });
        }
      } catch {
        setResult({
          passed,
          score: finalScore,
          total,
          stars: computedStars,
          gemsEarned: 0,
          isFirstClear: false,
          isPerfectBonus: false,
          streakIncremented: false,
          currentStreak: null,
          outOfHearts,
        });
      } finally {
        setSavingResult(false);
      }
    },
    [user, refreshGamification, toast]
  );

  const handleCheck = useCallback(() => {
    if (!currentQuestion || !selectedOption || checkedState !== "idle") return;
    const isCorrect = selectedOption === currentQuestion.answer;
    if (isCorrect) {
      setCheckedState("correct");
      setScore((prev) => prev + 1);
      playCorrectSfx();
      const sentence = currentQuestion.fullSentence;
      window.setTimeout(() => {
        speakMandarin(sentence, 0.95);
      }, 420);
    } else {
      setCheckedState("wrong");
      setHearts((prev) => Math.max(0, prev - 1));
      playWrongSfx();
    }
  }, [currentQuestion, selectedOption, checkedState]);

  const handleNext = useCallback(() => {
    if (!activeStage || checkedState === "idle") return;

    // If hearts hit 0 after a wrong answer, end run
    if (hearts <= 0) {
      finishStage(activeStage, score, true);
      return;
    }

    const nextIdx = questionIdx + 1;
    if (nextIdx >= activeStage.questions.length) {
      finishStage(activeStage, score, false);
      return;
    }

    setQuestionIdx(nextIdx);
    setShuffledOptions(shuffleOptions(activeStage.questions[nextIdx].options));
    setSelectedOption(null);
    setCheckedState("idle");
  }, [activeStage, checkedState, hearts, questionIdx, score, finishStage]);

  // Keyboard shortcuts during quiz (1-4 to pick option, Enter to check/next)
  useEffect(() => {
    if (!activeStage || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (checkedState === "idle") {
        if (["1", "2", "3", "4"].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (shuffledOptions[idx]) {
            setSelectedOption(shuffledOptions[idx].hanzi);
            speak(shuffledOptions[idx].hanzi);
          }
        } else if (e.key === "Enter" && selectedOption) {
          e.preventDefault();
          handleCheck();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeStage,
    result,
    checkedState,
    shuffledOptions,
    selectedOption,
    handleCheck,
    handleNext,
  ]);

  // ============================================================================
  // VIEW 1: RESULT SCREEN
  // ============================================================================
  if (activeStage && result) {
    const nextStage = getStagesByHsk(activeStage.hskLevel).find(
      (s) => s.stageNumber === activeStage.stageNumber + 1
    );
    const pct = Math.round((result.score / Math.max(1, result.total)) * 100);

    return (
      <div className="max-w-lg mx-auto px-4 py-8 sm:py-12">
        {result.passed && <CelebrationSplash />}

        <div className="animate-dm-pop rounded-[28px] overflow-hidden border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#23283A] shadow-2xl">
          {/* Expressive Game-Style Victory / Retry Header */}
          <div
            className={`relative px-6 pt-8 pb-7 text-center overflow-hidden ${
              result.passed
                ? "bg-gradient-to-b from-amber-50 via-orange-50/50 to-white dark:from-[#332B24] dark:via-[#2A2633] dark:to-[#23283A]"
                : "bg-gradient-to-b from-rose-50 via-rose-50/30 to-white dark:from-[#352028] dark:via-[#2A2331] dark:to-[#23283A]"
            }`}
          >
            {result.passed ? (
              <div className="space-y-3">
                {/* Celebrating Mascot + Staggered Stars */}
                <div className="relative flex flex-col items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="animate-dm-ring absolute w-32 h-32 rounded-full border-4 border-amber-400/50 pointer-events-none"
                  />
                  <MandarinMascot mood="celebrate" size={112} />
                  <div className="flex items-end justify-center gap-1.5 -mt-1">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        style={{ animationDelay: `${n * 140}ms` }}
                        className={`transition-all ${
                          n === 2 ? "w-10 h-10 -translate-y-1.5" : "w-8 h-8"
                        } ${
                          n <= result.stars
                            ? "animate-dm-pop text-amber-400 fill-amber-400 drop-shadow-[0_4px_10px_rgba(251,191,36,0.45)]"
                            : "text-stone-200 dark:text-[#343B54]"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-amber-600 dark:text-amber-400">
                    HSK {activeStage.hskLevel} · Level {activeStage.stageNumber}
                  </p>
                  <h1 className="text-3xl font-black text-stone-900 dark:text-white tracking-tight mt-1">
                    {result.stars === 3
                      ? "Sempurna!"
                      : result.stars === 2
                      ? "Keren Banget!"
                      : "Level Terbuka!"}
                  </h1>
                  <p className="text-sm font-semibold text-stone-500 dark:text-stone-400 mt-1">
                    {activeStage.title}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <MandarinMascot mood="sad" size={112} />
                <div>
                  <h1 className="text-2xl font-black text-stone-900 dark:text-white">
                    {result.outOfHearts ? "Nyawa Habis!" : "Dikit Lagi!"}
                  </h1>
                  <p className="text-sm font-semibold text-stone-500 dark:text-stone-400 mt-1">
                    Target minimal 60% benar untuk lanjut ke level berikutnya.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Body: Tactile Score & Gems Tiles */}
          <div className="px-6 pb-6 space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-500 text-white p-1 border-b-4 border-emerald-700 shadow-sm">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-center py-1 text-emerald-50">
                  Akurasi
                </p>
                <div className="rounded-xl bg-white dark:bg-[#1B1F2E] py-3 text-center">
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-none">
                    {pct}%
                  </p>
                  <p className="text-[11px] font-bold text-stone-400 mt-1">
                    {result.score}/{result.total} benar
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-sky-500 text-white p-1 border-b-4 border-sky-700 shadow-sm">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-center py-1 text-sky-50">
                  Gems
                </p>
                <div className="rounded-xl bg-white dark:bg-[#1B1F2E] py-3 text-center">
                  <p className="text-2xl font-black text-sky-600 dark:text-sky-400 inline-flex items-center justify-center gap-1 tabular-nums leading-none">
                    <Gem className="w-5 h-5 fill-sky-400/30" />+
                    {result.gemsEarned}
                  </p>
                  <p className="text-[11px] font-bold text-stone-400 mt-1">
                    {!user
                      ? "Login dulu"
                      : result.isPerfectBonus
                      ? "Bonus Perfect!"
                      : result.isFirstClear
                      ? "First Clear!"
                      : "Latihan Ulang"}
                  </p>
                </div>
              </div>
            </div>

            {!user && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
                <span>Masuk Google buat simpan level &amp; kumpulin Gems!</span>
                <Link
                  href="/login"
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF5A5F] text-white font-extrabold"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Masuk
                </Link>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-1">
              {result.passed && nextStage ? (
                <button
                  type="button"
                  onClick={() => startStage(nextStage)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer shadow-md"
                >
                  <span>Lanjut Level {nextStage.stageNumber}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startStage(activeStage)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer shadow-md"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Coba Lagi</span>
                </button>
              )}

              <div className="flex items-center gap-2.5">
                {result.passed && nextStage && (
                  <button
                    type="button"
                    onClick={() => startStage(activeStage)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl bg-stone-100 dark:bg-[#1B1F2E] hover:bg-stone-200/80 dark:hover:bg-[#30364D] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Ulangi</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={exitStage}
                  className="flex-1 py-2.5 px-4 rounded-2xl bg-stone-100 dark:bg-[#1B1F2E] hover:bg-stone-200/80 dark:hover:bg-[#30364D] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  Peta Level
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: INTERACTIVE QUIZ SESSION
  // ============================================================================
  if (activeStage && currentQuestion) {
    const progressPct =
      ((questionIdx + (checkedState !== "idle" ? 1 : 0)) /
        activeStage.questions.length) *
      100;

    return (
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-44 sm:pt-7 sm:pb-40 space-y-5">
        {/* Top Session Bar: Close, Progress Bar, Hearts, Pinyin Toggle */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={exitStage}
            aria-label="Keluar latihan"
            className="p-2 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex-1 h-3.5 rounded-full bg-stone-200 dark:bg-[#262B3D] overflow-hidden border border-stone-300/60 dark:border-[#343B54]">
            <div
              className="h-full bg-gradient-to-r from-[#FF5A5F] to-amber-400 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(6, progressPct)}%` }}
            />
          </div>

          {/* Hearts */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-4 h-4 transition-all ${
                  idx < hearts
                    ? "text-[#FF5A5F] fill-[#FF5A5F]"
                    : "text-stone-300 dark:text-stone-600"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowPinyin((v) => !v)}
            title="Tampilkan / sembunyikan Pinyin"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-2xl text-xs font-extrabold border-2 cursor-pointer transition-colors ${
              showPinyin
                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
                : "bg-white dark:bg-[#262B3D] border-stone-200 dark:border-[#343B54] text-stone-400"
            }`}
          >
            {showPinyin ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Pinyin</span>
          </button>
        </div>

        {/* Stage Label */}
        <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-2">
            <HskBadge level={activeStage.hskLevel} size="sm" />
            <span>
              Level {activeStage.stageNumber}: {activeStage.title}
            </span>
          </span>
          <span className="tabular-nums">
            Soal {questionIdx + 1} / {activeStage.questions.length}
          </span>
        </div>

        {/* Sentence Prompt Card */}
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-stone-400">
              Lengkapi kalimat berikut
            </span>
            <button
              type="button"
              onClick={() => speak(currentQuestion.fullSentence)}
              title="Dengarkan pengucapan kalimat"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] text-xs font-bold transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Dengar</span>
            </button>
          </div>

          {/* Hanzi Sentence with Blank */}
          <div className="text-center py-3">
            <p className="hanzi-font text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 leading-relaxed flex flex-wrap items-center justify-center gap-1.5">
              {currentQuestion.sentenceBefore && (
                <span>{currentQuestion.sentenceBefore}</span>
              )}
              <span
                className={`inline-flex justify-center min-w-[54px] min-h-[44px] sm:min-h-[48px] px-3 py-1 rounded-2xl border-2 border-b-4 transition-all ${
                  selectedOption ? "items-center" : "items-end pb-2"
                } ${
                  checkedState === "correct"
                    ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-700 dark:text-emerald-300"
                    : checkedState === "wrong"
                    ? "bg-rose-50 dark:bg-rose-950/50 border-[#FF5A5F] text-[#FF5A5F]"
                    : selectedOption
                    ? "bg-sky-50 dark:bg-sky-950/40 border-sky-400 text-sky-700 dark:text-sky-300"
                    : "bg-stone-100 dark:bg-[#1D2130] border-dashed border-stone-300 dark:border-[#444D6B] text-stone-400"
                }`}
              >
                {selectedOption ? (
                  selectedOption
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-block w-6 h-0.5 rounded-full bg-stone-400/80 dark:bg-stone-500"
                  />
                )}
              </span>
              {currentQuestion.sentenceAfter && (
                <span>{currentQuestion.sentenceAfter}</span>
              )}
            </p>

            {/* Pinyin line (shown immediately when Pinyin toggle is ON; hides answer pinyin until checked) */}
            {showPinyin && (() => {
              const selectedObj = shuffledOptions.find(
                (o) => o.hanzi === selectedOption
              );
              const escapedAnswer = currentQuestion.answerPinyin.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
              );
              const displayPinyin =
                checkedState !== "idle"
                  ? currentQuestion.fullPinyin
                  : currentQuestion.fullPinyin.replace(
                      new RegExp(escapedAnswer, "i"),
                      selectedObj ? selectedObj.pinyin : "…"
                    );
              return (
                <p className="text-sm sm:text-base font-semibold text-[#FF5A5F] mt-2.5 tracking-wide">
                  {displayPinyin}
                </p>
              );
            })()}

            {/* Indonesian Meaning Clue */}
            <p className="text-sm sm:text-base font-bold text-stone-600 dark:text-stone-300 mt-4 px-4 py-2.5 rounded-2xl bg-stone-50 dark:bg-[#1D2130] inline-block">
              “{currentQuestion.meaningId}”
            </p>
          </div>
        </div>

        {/* 4 Option Tiles */}
        <div className="grid grid-cols-2 gap-3">
          {shuffledOptions.map((opt, idx) => {
            const isSelected = selectedOption === opt.hanzi;
            const isCorrectAnswer = opt.hanzi === currentQuestion.answer;

            let tileStyle =
              "bg-white dark:bg-[#262B3D] border-stone-200 dark:border-[#343B54] text-stone-900 dark:text-stone-100 hover:border-sky-400 dark:hover:border-sky-500";

            if (checkedState !== "idle") {
              if (isCorrectAnswer) {
                tileStyle =
                  "bg-emerald-50 dark:bg-emerald-950/45 border-emerald-500 text-emerald-800 dark:text-emerald-200";
              } else if (isSelected && !isCorrectAnswer) {
                tileStyle =
                  "bg-rose-50 dark:bg-rose-950/45 border-[#FF5A5F] text-rose-800 dark:text-rose-200";
              } else {
                tileStyle =
                  "bg-stone-50 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-400 opacity-60";
              }
            } else if (isSelected) {
              tileStyle =
                "bg-sky-50 dark:bg-sky-950/40 border-sky-500 text-sky-900 dark:text-sky-100 ring-2 ring-sky-400/30";
            }

            return (
              <button
                key={opt.hanzi}
                type="button"
                disabled={checkedState !== "idle"}
                onClick={() => {
                  setSelectedOption(opt.hanzi);
                  speak(opt.hanzi);
                }}
                className={`relative p-4 rounded-2xl border-2 border-b-4 text-center transition-all ${
                  checkedState === "idle"
                    ? "cursor-pointer active:border-b-2 active:translate-y-0.5"
                    : "cursor-default"
                } ${tileStyle}`}
              >
                <span className="absolute top-2 left-2.5 text-[10px] font-extrabold text-stone-400 dark:text-stone-500">
                  {idx + 1}
                </span>
                <span className="hanzi-font text-xl sm:text-2xl font-extrabold block">
                  {opt.hanzi}
                </span>
                {showPinyin && (
                  <span className="text-xs font-semibold text-stone-500 dark:text-stone-400 block mt-0.5">
                    {opt.pinyin}
                  </span>
                )}
                {checkedState !== "idle" && (
                  <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400 block mt-1">
                    {opt.meaningId}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Fixed Bottom Action / Feedback Drawer (Duolingo-style — never requires scrolling!) */}
        <div
          className={`fixed bottom-[64px] md:bottom-0 left-0 right-0 z-30 border-t-2 transition-colors ${
            checkedState === "correct"
              ? "bg-emerald-50/98 dark:bg-[#192D26]/98 border-emerald-400 dark:border-emerald-700 shadow-[0_-8px_24px_rgba(16,185,129,0.16)]"
              : checkedState === "wrong"
              ? "bg-rose-50/98 dark:bg-[#311B22]/98 border-[#FF5A5F] shadow-[0_-8px_24px_rgba(255,90,95,0.18)]"
              : "bg-[#F8F7F5]/95 dark:bg-[#1E2230]/95 border-stone-200 dark:border-[#343B54] backdrop-blur-md"
          }`}
        >
          <div className="max-w-2xl mx-auto px-4 py-3 sm:py-3.5">
            {checkedState === "idle" ? (
              <button
                type="button"
                disabled={!selectedOption}
                onClick={handleCheck}
                className={`w-full py-3.5 px-6 rounded-2xl text-sm font-extrabold transition-all ${
                  selectedOption
                    ? "bg-[#FF5A5F] hover:bg-rose-500 text-white border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 cursor-pointer shadow-md"
                    : "bg-stone-200 dark:bg-[#262B3D] text-stone-400 dark:text-stone-500 cursor-not-allowed"
                }`}
              >
                Periksa Jawaban
              </button>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MandarinMascot
                    mood={checkedState === "correct" ? "celebrate" : "sad"}
                    size={48}
                    className="shrink-0"
                  />
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p
                      className={`text-sm font-extrabold leading-tight ${
                        checkedState === "correct"
                          ? "text-emerald-800 dark:text-emerald-200"
                          : "text-rose-800 dark:text-rose-200"
                      }`}
                    >
                      {checkedState === "correct"
                        ? "Benar! Mantap 🎉"
                        : `Kurang tepat — Jawaban: ${currentQuestion.answer} (${currentQuestion.answerPinyin})`}
                    </p>
                    <p className="text-xs font-semibold text-stone-700 dark:text-stone-300 leading-snug line-clamp-2">
                      {currentQuestion.explanation}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingResult}
                  onClick={handleNext}
                  className={`w-full sm:w-auto sm:min-w-[150px] shrink-0 py-3 px-6 rounded-2xl text-sm font-extrabold text-white border-b-4 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2 ${
                    checkedState === "correct"
                      ? "bg-emerald-500 hover:bg-emerald-400 border-emerald-700"
                      : "bg-[#FF5A5F] hover:bg-rose-500 border-rose-800"
                  }`}
                >
                  <span>
                    {savingResult
                      ? "Menyimpan..."
                      : hearts <= 0
                      ? "Lihat Hasil"
                      : questionIdx + 1 >= activeStage.questions.length
                      ? "Lihat Hasil"
                      : "Lanjut"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: DUOLINGO-STYLE LEVEL MAP
  // ============================================================================
  const offsets = ["translate-x-0", "sm:-translate-x-10", "sm:translate-x-10"];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <MandarinMascot mood="happy" size={76} className="shrink-0" />
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FF5A5F]">
              <Gamepad2 className="w-4 h-4" />
              <span>Latihan · HSK 1–6</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
              Lengkapi Kalimat
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Selesaikan tiap level bersama Xiao Bao untuk buka tahap berikutnya &amp; kumpulkan Gems!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border-2 border-amber-200 dark:border-amber-800/60 text-center">
            <p className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-400">
              Bintang
            </p>
            <p className="text-base font-extrabold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 tabular-nums">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
              {totalStats.stars}/{totalStats.maxStars}
            </p>
          </div>
          <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border-2 border-emerald-200 dark:border-emerald-800/60 text-center">
            <p className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400">
              Selesai
            </p>
            <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 tabular-nums">
              <Trophy className="w-4 h-4 text-emerald-500" />
              {totalStats.completed}/{totalStats.totalStages}
            </p>
          </div>
        </div>
      </div>

      {/* Guest Info Banner */}
      {!authLoading && !user && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
            <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
            <span>
              Kamu bisa langsung coba Level 1! Masuk dengan Google untuk
              menyimpan progres, membuka level berikutnya, dan dapat Streak +
              Gems.
            </span>
          </div>
          <Link
            href="/login"
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold border-b-4 border-rose-800 hover:bg-rose-500 transition-all"
          >
            <LogIn className="w-3.5 h-3.5" />
            Masuk Google
          </Link>
        </div>
      )}

      {/* HSK 1–6 Level Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {HSK_LEVELS.map((lvl) => {
          const lvlStages = getStagesByHsk(lvl);
          const doneCount = lvlStages.filter(
            (s) => progressMap[`${lvl}-${s.stageNumber}`]?.completed
          ).length;
          const active = selectedHsk === lvl;

          return (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedHsk(lvl)}
              className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer flex items-center gap-2 ${
                active
                  ? "bg-[#FF5A5F] text-white border-rose-700 border-b-4 shadow-sm"
                  : "bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/50"
              }`}
            >
              <span>HSK {lvl}</span>
              <span
                className={`px-1.5 py-0.5 rounded-lg text-[10px] tabular-nums ${
                  active
                    ? "bg-white/20 text-white"
                    : doneCount === lvlStages.length
                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                    : "bg-stone-100 dark:bg-[#1D2130] text-stone-500 dark:text-stone-400"
                }`}
              >
                {doneCount}/{lvlStages.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Duolingo-Style Winding Stage Path */}
      <div className="relative py-6">
        {/* Vertical dashed connector */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute left-1/2 top-12 bottom-12 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-stone-300 dark:border-[#343B54]"
        />

        {loadingProgress ? (
          <div className="space-y-5 max-w-md mx-auto">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-3xl bg-stone-200 dark:bg-[#262B3D] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="relative space-y-5 flex flex-col items-center">
            {stagesForHsk.map((stage, idx) => {
              const prog = progressMap[`${stage.hskLevel}-${stage.stageNumber}`];
              const unlocked = isStageUnlocked(stage.hskLevel, stage.stageNumber);
              const completed = Boolean(prog?.completed);
              const stars = prog?.stars ?? 0;
              const isCurrentNext = unlocked && !completed;
              const offsetClass = offsets[idx % offsets.length];

              return (
                <div
                  key={`${stage.hskLevel}-${stage.stageNumber}`}
                  className={`w-full max-w-md transition-transform ${offsetClass}`}
                >
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => startStage(stage)}
                    className={`w-full text-left p-4 sm:p-5 rounded-3xl border-2 border-b-4 transition-all flex items-center gap-4 ${
                      !unlocked
                        ? "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] opacity-65 cursor-not-allowed"
                        : completed
                        ? "bg-white dark:bg-[#262B3D] border-emerald-400 dark:border-emerald-700 hover:border-emerald-500 active:border-b-2 active:translate-y-0.5 cursor-pointer shadow-sm"
                        : "bg-white dark:bg-[#262B3D] border-[#FF5A5F] ring-4 ring-rose-500/10 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 active:border-b-2 active:translate-y-0.5 cursor-pointer shadow-md"
                    }`}
                  >
                    {/* Stage Circle Badge */}
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 font-extrabold text-lg border-b-4 ${
                        !unlocked
                          ? "bg-stone-200 dark:bg-[#2A3045] border-stone-300 dark:border-[#343B54] text-stone-400"
                          : completed
                          ? "bg-emerald-500 border-emerald-700 text-white"
                          : "bg-[#FF5A5F] border-rose-800 text-white"
                      }`}
                    >
                      {!unlocked ? (
                        <Lock className="w-5 h-5" />
                      ) : completed ? (
                        <Check className="w-7 h-7 stroke-[3]" />
                      ) : (
                        <span>{stage.stageNumber}</span>
                      )}
                    </div>

                    {/* Stage Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                          Level {stage.stageNumber}
                        </span>
                        {isCurrentNext && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF5A5F] text-white text-[10px] font-extrabold tracking-wide">
                            MULAI
                          </span>
                        )}
                        {!completed && unlocked && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-sky-600 dark:text-sky-400">
                            <Gem className="w-3 h-3 fill-sky-400/30" />
                            +15
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">
                        {stage.title}
                      </h3>
                      <p className="text-xs font-medium text-stone-500 dark:text-stone-400 line-clamp-1">
                        {stage.subtitle}
                      </p>

                      {/* Stars Row */}
                      <div className="flex items-center gap-1 pt-0.5">
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            className={`w-4 h-4 ${
                              n <= stars
                                ? "text-amber-400 fill-amber-400"
                                : "text-stone-200 dark:text-[#343B54]"
                            }`}
                          />
                        ))}
                        <span className="text-[11px] font-bold text-stone-400 ml-1">
                          {stage.questions.length} soal
                        </span>
                      </div>
                    </div>

                    {unlocked && (
                      <ArrowRight
                        className={`w-5 h-5 shrink-0 ${
                          completed ? "text-emerald-500" : "text-[#FF5A5F]"
                        }`}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
