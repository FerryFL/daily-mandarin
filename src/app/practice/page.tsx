"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { CelebrationSplash } from "@/components/CelebrationSplash";
import { MandarinMascot } from "@/components/MandarinMascot";
import {
  BambooDecor,
  CloudDecor,
  HanziCharm,
  LanternDecor,
  TeaCupDecor,
} from "@/components/PracticeDecorations";
import { HskBadge } from "@/components/HskBadge";
import { HorizontalScrollStrip } from "@/components/HorizontalScrollStrip";
import { WordDetailModal } from "@/components/WordDetailModal";
import {
  FILL_BLANK_STAGES,
  getStagesByHsk,
  getUnitsByHsk,
  type FillBlankOption,
  type FillBlankStage,
} from "@/lib/mandarin/fill-blank-data";
import {
  buildCharBreakdown,
  segmentAndAnnotate,
} from "@/lib/mandarin/processor";
import {
  preloadMandarin,
  speakMandarin,
  stopMandarinAudio,
} from "@/lib/mandarin/tts";
import {
  playCorrectSfx,
  playStageFailSfx,
  playWrongSfx,
} from "@/lib/mandarin/sfx";
import {
  formatHskLevelLabel,
  type CaptionToken,
  type HskLevel,
  type HskVersion,
  type MandarinCaption,
} from "@/types/mandarin";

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

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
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

function buildTokenFromOption(
  opt: FillBlankOption,
  version: HskVersion
): CaptionToken {
  const { tokens } = segmentAndAnnotate(opt.hanzi, version);
  const first = tokens.find((tok) => !tok.is_punctuation);
  if (first && first.text === opt.hanzi) {
    return {
      ...first,
      pinyin: opt.pinyin || first.pinyin,
      meaning_id: opt.meaningId || first.meaning_id,
    };
  }
  return {
    text: opt.hanzi,
    pinyin: opt.pinyin,
    meaning_id: opt.meaningId,
    meaning_en: first?.meaning_en || "",
    hsk_level: first?.hsk_level ?? null,
    chars: buildCharBreakdown(opt.hanzi, undefined, version),
  };
}

export default function PracticePage() {
  const { user, loading: authLoading } = useAuth();
  const { refresh: refreshGamification, recordActivity } = useGamification();
  const { hskVersion, hskLevels, t } = usePreferences();
  const toast = useToast();

  // Map view state
  const [selectedHsk, setSelectedHsk] = useState<HskLevel>(1);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null);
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
  const [breakingHeartIdx, setBreakingHeartIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [showPinyin, setShowPinyin] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [selectedWord, setSelectedWord] = useState<CaptionToken | null>(null);
  const [bookmarkedWords, setBookmarkedWords] = useState<Set<string>>(new Set());
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const correctSpeakTimerRef = useRef<number | null>(null);
  const heartBreakTimerRef = useRef<number | null>(null);
  const savingResultRef = useRef(false);

  const clearPendingAudio = useCallback(() => {
    if (correctSpeakTimerRef.current !== null) {
      window.clearTimeout(correctSpeakTimerRef.current);
      correctSpeakTimerRef.current = null;
    }
    stopMandarinAudio();
  }, []);

  useEffect(() => {
    return () => {
      clearPendingAudio();
      if (heartBreakTimerRef.current !== null) {
        window.clearTimeout(heartBreakTimerRef.current);
      }
    };
  }, [clearPendingAudio]);

  // Play stage fail SFX when showing the failed result screen (out of hearts / < 60%)
  useEffect(() => {
    if (result && !result.passed) {
      playStageFailSfx();
    }
  }, [result]);

  // Fetch user progress
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setProgressMap({});
      setBookmarkedWords(new Set());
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
  }, [user, authLoading]);

  const isGuest = !authLoading && !user;

  useEffect(() => {
    if (isGuest && selectedHsk !== 1) {
      setSelectedHsk(1);
    } else if (hskVersion === "2.0" && selectedHsk === 7) {
      setSelectedHsk(6);
    }
  }, [hskVersion, selectedHsk, isGuest]);

  const unitsForHsk = useMemo(
    () => getUnitsByHsk(selectedHsk),
    [selectedHsk]
  );

  // Close node popover when switching HSK tab
  useEffect(() => {
    setSelectedNodeKey(null);
  }, [selectedHsk]);

  const totalStats = useMemo(() => {
    let completed = 0;
    let stars = 0;
    const allowedStages = FILL_BLANK_STAGES.filter((s) =>
      hskLevels.includes(s.hskLevel)
    );
    const totalStages = allowedStages.length;
    for (const s of allowedStages) {
      const p = progressMap[`${s.hskLevel}-${s.stageNumber}`];
      if (p?.completed) completed += 1;
      stars += p?.stars ?? 0;
    }
    return { completed, totalStages, stars, maxStars: totalStages * 3 };
  }, [progressMap, hskLevels]);

  const isStageUnlocked = useCallback(
    (hsk: HskLevel, stageNum: number): boolean => {
      if (!user) return hsk === 1 && stageNum === 1;
      if (stageNum <= 1) return true;
      const prev = progressMap[`${hsk}-${stageNum - 1}`];
      return Boolean(prev?.completed);
    },
    [progressMap, user]
  );

  const speak = useCallback(
    (text: string) => {
      clearPendingAudio();
      speakMandarin(text, 0.95);
    },
    [clearPendingAudio]
  );

  const startStage = useCallback(
    (stage: FillBlankStage) => {
      if (!user && (stage.hskLevel !== 1 || stage.stageNumber !== 1)) {
        toast.info(
          "Mode tamu hanya bisa mencoba HSK 1 Level 1 Sub-level 1. Masuk dengan Google untuk lanjut!"
        );
        return;
      }
      clearPendingAudio();
      const shuffledQuestions = shuffleArray(stage.questions);
      const randomizedStage: FillBlankStage = {
        ...stage,
        questions: shuffledQuestions,
      };
      setActiveStage(randomizedStage);
      setQuestionIdx(0);
      setShuffledOptions(shuffleArray(shuffledQuestions[0].options));
      setSelectedOption(null);
      setCheckedState("idle");
      setHearts(MAX_HEARTS);
      setBreakingHeartIdx(null);
      setScore(0);
      setResult(null);
      setSelectedWord(null);
      savingResultRef.current = false;
      setSavingResult(false);
    },
    [clearPendingAudio, user, toast]
  );

  const exitStage = () => {
    if (savingResult) return;
    clearPendingAudio();
    setSelectedWord(null);
    setActiveStage(null);
    setResult(null);
  };

  const currentQuestion = activeStage?.questions[questionIdx] ?? null;

  const sentenceTokens = useMemo(() => {
    if (!currentQuestion) {
      return { before: [] as CaptionToken[], after: [] as CaptionToken[] };
    }
    return {
      before: currentQuestion.sentenceBefore
        ? segmentAndAnnotate(currentQuestion.sentenceBefore).tokens
        : [],
      after: currentQuestion.sentenceAfter
        ? segmentAndAnnotate(currentQuestion.sentenceAfter).tokens
        : [],
    };
  }, [currentQuestion]);

  const contextCaption = useMemo<MandarinCaption | null>(() => {
    if (!currentQuestion || checkedState === "idle") return null;
    return {
      id: currentQuestion.id,
      video_id: "",
      section_id: null,
      line_order: 0,
      start_time: 0,
      end_time: 0,
      hanzi: currentQuestion.fullSentence,
      pinyin: currentQuestion.fullPinyin,
      meaning_id: currentQuestion.meaningId,
      meaning_en: null,
      tokens: [],
    };
  }, [currentQuestion, checkedState]);

  const handleToggleWordBookmark = useCallback(
    async (token: CaptionToken, caption: MandarinCaption | null) => {
      if (!user) return;
      setBookmarkLoading(true);
      const alreadySaved = bookmarkedWords.has(token.text);

      try {
        if (alreadySaved) {
          const res = await fetch(
            `/api/bookmarks/words?hanzi=${encodeURIComponent(token.text)}`,
            { method: "DELETE" }
          );
          if (res.ok) {
            setBookmarkedWords((prev) => {
              const next = new Set(prev);
              next.delete(token.text);
              return next;
            });
            toast.success(`"${token.text}" ${t.toastWordRemoved}`);
          }
        } else {
          const res = await fetch("/api/bookmarks/words", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              hanzi: token.text,
              pinyin: token.pinyin,
              meaning_id: token.meaning_id || "-",
              meaning_en: token.meaning_en || null,
              hsk_level: token.hsk_level,
              chars: token.chars ?? [],
              context_sentence: caption?.hanzi ?? null,
              context_pinyin: caption?.pinyin ?? null,
              context_meaning_id: caption?.meaning_id ?? null,
              context_meaning_en: caption?.meaning_en ?? null,
              video_id: null,
              video_title: activeStage
                ? `Latihan ${formatHskLevelLabel(activeStage.hskLevel)} · Level ${activeStage.stageNumber}`
                : "Latihan",
              timestamp_seconds: null,
            }),
          });
          if (res.ok) {
            setBookmarkedWords((prev) => new Set(prev).add(token.text));
            toast.success(`"${token.text}" ${t.toastWordSaved}`);
            recordActivity("bookmark", {
              hanzi: token.text,
              source: "practice",
            });
          }
        }
      } finally {
        setBookmarkLoading(false);
      }
    },
    [user, bookmarkedWords, activeStage, recordActivity, toast, t]
  );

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

    return () => {
      clearPendingAudio();
    };
  }, [currentQuestion, result, activeStage, questionIdx, clearPendingAudio]);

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

      if (savingResultRef.current) return;
      savingResultRef.current = true;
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
        savingResultRef.current = false;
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
      if (correctSpeakTimerRef.current !== null) {
        window.clearTimeout(correctSpeakTimerRef.current);
      }
      const sentence = currentQuestion.fullSentence;
      correctSpeakTimerRef.current = window.setTimeout(() => {
        correctSpeakTimerRef.current = null;
        speakMandarin(sentence, 0.95);
      }, 420);
    } else {
      setCheckedState("wrong");
      const lostIdx = hearts - 1;
      setHearts((prev) => Math.max(0, prev - 1));
      if (lostIdx >= 0) {
        setBreakingHeartIdx(lostIdx);
        if (heartBreakTimerRef.current !== null) {
          window.clearTimeout(heartBreakTimerRef.current);
        }
        heartBreakTimerRef.current = window.setTimeout(() => {
          heartBreakTimerRef.current = null;
          setBreakingHeartIdx(null);
        }, 760);
      }
      playWrongSfx();
    }
  }, [currentQuestion, selectedOption, checkedState, hearts]);

  const handleNext = useCallback(() => {
    if (!activeStage || checkedState === "idle" || savingResult || savingResultRef.current) return;

    // Stop any playing/pending audio from the previous question immediately
    clearPendingAudio();
    setSelectedWord(null);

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
    setShuffledOptions(shuffleArray(activeStage.questions[nextIdx].options));
    setSelectedOption(null);
    setCheckedState("idle");
  }, [activeStage, checkedState, savingResult, clearPendingAudio, hearts, questionIdx, score, finishStage]);

  // Keyboard shortcuts during quiz (1-4 to pick option, Enter to check/next, Escape to close word modal)
  useEffect(() => {
    if (!activeStage || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedWord) {
        if (e.key === "Escape") {
          e.preventDefault();
          setSelectedWord(null);
        }
        return;
      }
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
      } else if (e.key === "Enter" && !savingResult) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeStage,
    result,
    selectedWord,
    checkedState,
    savingResult,
    shuffledOptions,
    selectedOption,
    speak,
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
              {result.passed && !user ? (
                <Link
                  href="/login"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all shadow-md"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk untuk Lanjut Level Berikutnya</span>
                </Link>
              ) : result.passed && nextStage ? (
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
                {result.passed && (nextStage || !user) && (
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
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-24 md:pb-32 sm:pt-7 space-y-5">
        {/* Top Session Bar: Close, Progress Bar, Hearts, Pinyin Toggle */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={savingResult}
            onClick={exitStage}
            aria-label="Keluar latihan"
            className="p-2 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 ${
              breakingHeartIdx !== null ? "animate-dm-hearts-shake" : ""
            }`}
          >
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => {
              const isFilled = idx < hearts;
              const isBreaking = idx === breakingHeartIdx;
              return (
                <span
                  key={idx}
                  className="relative inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7"
                >
                  <Heart
                    className={`w-6 h-6 sm:w-7 sm:h-7 transition-all duration-300 ${
                      isFilled
                        ? "text-[#FF5A5F] fill-[#FF5A5F] scale-100"
                        : isBreaking
                        ? "text-stone-300/60 dark:text-stone-600/60 scale-90"
                        : "text-stone-300 dark:text-stone-600 scale-95"
                    }`}
                  />
                  {isBreaking && (
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                    >
                      <defs>
                        <clipPath id={`heart-left-${idx}`}>
                          <polygon points="0,0 12.5,0 10,8 13,13 10.5,18 12,24 0,24" />
                        </clipPath>
                        <clipPath id={`heart-right-${idx}`}>
                          <polygon points="12.5,0 24,0 24,24 12,24 10.5,18 13,13 10,8" />
                        </clipPath>
                      </defs>
                      {/* Left cracked half */}
                      <g
                        clipPath={`url(#heart-left-${idx})`}
                        className="animate-dm-heart-crack-left"
                      >
                        <path
                          d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
                          fill="#FF5A5F"
                          stroke="#E11D48"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                      </g>
                      {/* Right cracked half */}
                      <g
                        clipPath={`url(#heart-right-${idx})`}
                        className="animate-dm-heart-crack-right"
                      >
                        <path
                          d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
                          fill="#FF5A5F"
                          stroke="#E11D48"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                        />
                      </g>
                      {/* Jagged crack flash down the middle */}
                      <path
                        d="M12.3 4.8 L10.2 9.2 L13.1 13 L10.8 17.6 L12 20.4"
                        fill="none"
                        stroke="#FFF1F2"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="animate-dm-heart-crack-flash"
                      />
                    </svg>
                  )}
                </span>
              );
            })}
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

          {/* Hanzi Sentence with Blank (click any Hanzi word for detail popup) */}
          <div className="text-center py-3">
            <div className="hanzi-font text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 leading-relaxed flex flex-wrap items-center justify-center gap-1">
              {sentenceTokens.before.map((tok, idx) =>
                tok.is_punctuation ? (
                  <span key={`b-${idx}`} className="text-stone-500 dark:text-stone-400">
                    {tok.text}
                  </span>
                ) : (
                  <button
                    key={`b-${idx}`}
                    type="button"
                    onClick={() => setSelectedWord(tok)}
                    title="Klik untuk lihat arti & detail Hanzi"
                    className={`px-1 py-0.5 rounded-xl border transition-colors cursor-pointer hover:border-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-[#FF5A5F] ${
                      bookmarkedWords.has(tok.text)
                        ? "bg-amber-100/80 dark:bg-amber-900/40 border-amber-400/70"
                        : "border-transparent"
                    }`}
                  >
                    {tok.text}
                  </button>
                )
              )}
              {(() => {
                const selectedOptObj = shuffledOptions.find(
                  (o) => o.hanzi === selectedOption
                );
                const canInspectBlank = Boolean(
                  selectedOptObj && checkedState !== "idle"
                );
                return (
                  <button
                    type="button"
                    disabled={!canInspectBlank}
                    onClick={() => {
                      if (selectedOptObj && checkedState !== "idle") {
                        setSelectedWord(
                          buildTokenFromOption(selectedOptObj, hskVersion)
                        );
                      }
                    }}
                    title={
                      canInspectBlank
                        ? "Klik untuk lihat arti & detail Hanzi"
                        : undefined
                    }
                    className={`inline-flex justify-center min-w-[54px] min-h-[44px] sm:min-h-[48px] px-3 py-1 rounded-2xl border-2 border-b-4 transition-all ${
                      selectedOption ? "items-center" : "items-end pb-2"
                    } ${
                      canInspectBlank
                        ? "cursor-pointer hover:brightness-95"
                        : "cursor-default"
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
                  </button>
                );
              })()}
              {sentenceTokens.after.map((tok, idx) =>
                tok.is_punctuation ? (
                  <span key={`a-${idx}`} className="text-stone-500 dark:text-stone-400">
                    {tok.text}
                  </span>
                ) : (
                  <button
                    key={`a-${idx}`}
                    type="button"
                    onClick={() => setSelectedWord(tok)}
                    title="Klik untuk lihat arti & detail Hanzi"
                    className={`px-1 py-0.5 rounded-xl border transition-colors cursor-pointer hover:border-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-[#FF5A5F] ${
                      bookmarkedWords.has(tok.text)
                        ? "bg-amber-100/80 dark:bg-amber-900/40 border-amber-400/70"
                        : "border-transparent"
                    }`}
                  >
                    {tok.text}
                  </button>
                )
              )}
            </div>

            <p className="text-[11px] font-semibold text-stone-400 dark:text-stone-500 mt-1.5">
              Klik kata Hanzi untuk lihat arti &amp; detailnya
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
                onClick={() => {
                  if (checkedState === "idle") {
                    setSelectedOption(opt.hanzi);
                    speak(opt.hanzi);
                  } else {
                    setSelectedWord(buildTokenFromOption(opt, hskVersion));
                  }
                }}
                title={
                  checkedState !== "idle"
                    ? "Klik untuk lihat detail Hanzi"
                    : undefined
                }
                className={`relative p-4 rounded-2xl border-2 border-b-4 text-center transition-all cursor-pointer active:border-b-2 active:translate-y-0.5 ${
                  checkedState !== "idle" ? "hover:opacity-100 hover:border-[#FF5A5F]" : ""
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
          className={`fixed bottom-[80px] md:bottom-0 left-0 right-0 md:right-72 lg:right-80 z-30 border-t-2 transition-colors ${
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
              <div className="flex flex-col gap-3">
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
                  className={`w-full py-3.5 px-6 rounded-2xl text-sm font-extrabold border-b-4 transition-all inline-flex items-center justify-center gap-2 ${
                    savingResult
                      ? "bg-stone-300 dark:bg-[#343B54] border-stone-400 dark:border-[#262B3D] text-stone-500 dark:text-stone-400 cursor-not-allowed opacity-80"
                      : checkedState === "correct"
                      ? "bg-emerald-500 hover:bg-emerald-400 border-emerald-700 text-white active:border-b-0 active:translate-y-0.5 cursor-pointer"
                      : "bg-[#FF5A5F] hover:bg-rose-500 border-rose-800 text-white active:border-b-0 active:translate-y-0.5 cursor-pointer"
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
                  {!savingResult && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        </div>
        <WordDetailModal
          token={selectedWord}
          caption={contextCaption}
          contextLabel="Konteks Kalimat"
          isBookmarked={
            selectedWord ? bookmarkedWords.has(selectedWord.text) : false
          }
          bookmarkLoading={bookmarkLoading}
          isLoggedIn={Boolean(user)}
          onClose={() => setSelectedWord(null)}
          onToggleBookmark={handleToggleWordBookmark}
        />
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: DUOLINGO-STYLE LEVEL & SUB-LEVEL ZIG-ZAG PATH
  // ============================================================================
  const ZIGZAG_OFFSETS = [
    "translate-x-0",
    "-translate-x-16 sm:-translate-x-24",
    "translate-x-16 sm:translate-x-24",
    "-translate-x-14 sm:-translate-x-20",
    "translate-x-14 sm:translate-x-20",
  ];

  const UNIT_THEMES = [
    {
      banner:
        "bg-[#FF5A5F] border-rose-700 text-white shadow-rose-500/15",
      badge: "bg-white/20 text-white",
      ring: "ring-rose-500/20",
      nodeActive: "bg-[#FF5A5F] border-rose-800 text-white",
      bubbleText: "text-[#FF5A5F]",
    },
    {
      banner:
        "bg-sky-500 border-sky-700 text-white shadow-sky-500/15",
      badge: "bg-white/20 text-white",
      ring: "ring-sky-500/20",
      nodeActive: "bg-sky-500 border-sky-700 text-white",
      bubbleText: "text-sky-600 dark:text-sky-400",
    },
    {
      banner:
        "bg-violet-500 border-violet-700 text-white shadow-violet-500/15",
      badge: "bg-white/20 text-white",
      ring: "ring-violet-500/20",
      nodeActive: "bg-violet-500 border-violet-700 text-white",
      bubbleText: "text-violet-600 dark:text-violet-400",
    },
  ];

  const activeHskStages = getStagesByHsk(selectedHsk);
  const activeHskDoneCount = activeHskStages.filter(
    (s) => progressMap[`${selectedHsk}-${s.stageNumber}`]?.completed
  ).length;
  const activeHskPct =
    activeHskStages.length > 0
      ? Math.round((activeHskDoneCount / activeHskStages.length) * 100)
      : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
      {/* Decorated Header Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-white via-white to-rose-50/70 dark:from-[#262B3D] dark:via-[#262B3D] dark:to-[#2E2538] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 shadow-sm space-y-4">
        {/* Ambient Decorative Motifs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#FF5A5F]/12 dark:bg-[#FF5A5F]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-amber-400/12 dark:bg-amber-400/10 blur-3xl"
        />
        <CloudDecor className="pointer-events-none absolute top-3 right-28 w-24 h-12 text-rose-200/50 dark:text-white/[0.04] hidden sm:block" />
        <LanternDecor className="pointer-events-none absolute -top-2 right-5 w-11 h-16 opacity-85 hidden sm:block" />
        <span
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-1 right-6 hanzi-font text-7xl font-black text-stone-900/[0.035] dark:text-white/[0.04] leading-none"
        >
          学
        </span>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className="absolute inset-1 rounded-full bg-rose-200/60 dark:bg-[#FF5A5F]/20 blur-md"
              />
              <MandarinMascot mood="happy" size={78} className="relative" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/60 text-[11px] font-extrabold uppercase tracking-wider text-[#FF5A5F]">
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>
                  Latihan · {hskVersion === "3.0" ? "HSK 1–9" : "HSK 1–6"}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
                Lengkapi Kalimat
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                Selesaikan tiap level bersama Xiao Bao untuk buka tahap berikutnya &amp; kumpulkan Gems!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 sm:pr-10">
            <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50/95 dark:bg-amber-950/40 border-2 border-amber-200 dark:border-amber-800/60 text-center shadow-xs">
              <p className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-400">
                Bintang
              </p>
              <p className="text-base font-extrabold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                {totalStats.stars}/{totalStats.maxStars}
              </p>
            </div>
            <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-50/95 dark:bg-emerald-950/40 border-2 border-emerald-200 dark:border-emerald-800/60 text-center shadow-xs">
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

        {/* Active HSK Progress Bar */}
        <div className="relative z-10 pt-3 border-t border-stone-200/70 dark:border-[#343B54]/80 flex items-center gap-3">
          <span className="text-[11px] font-extrabold text-stone-600 dark:text-stone-300 shrink-0">
            Progres {formatHskLevelLabel(selectedHsk)}
          </span>
          <div className="flex-1 h-2.5 rounded-full bg-stone-200/80 dark:bg-[#1B1F2E] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF5A5F] to-amber-400 transition-all duration-500"
              style={{ width: `${activeHskPct}%` }}
            />
          </div>
          <span className="text-[11px] font-extrabold text-[#FF5A5F] tabular-nums shrink-0">
            {activeHskDoneCount}/{activeHskStages.length} ({activeHskPct}%)
          </span>
        </div>
      </div>

      {/* Guest Info Banner */}
      {!authLoading && !user && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
            <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
            <span>
              Coba gratis di <strong>HSK 1 Level 1</strong>. Masuk untuk buka
              semua level, simpan progres, &amp; dapat Gems.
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

      {/* HSK Level Tabs */}
      <HorizontalScrollStrip
        scrollClassName="flex items-center gap-2 pb-1"
        fadeBgClass="from-[#F8F7F5] dark:from-[#1E2230]"
      >
        {hskLevels.map((lvl) => {
          const lvlStages = getStagesByHsk(lvl);
          const doneCount = lvlStages.filter(
            (s) => progressMap[`${lvl}-${s.stageNumber}`]?.completed
          ).length;
          const active = selectedHsk === lvl;
          const isLockedForGuest = isGuest && lvl > 1;

          return (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                if (isLockedForGuest) {
                  toast.info(
                    "Masuk dengan Google untuk membuka latihan HSK 2 ke atas!"
                  );
                  return;
                }
                setSelectedHsk(lvl);
              }}
              className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer flex items-center gap-2 ${
                active
                  ? "bg-[#FF5A5F] text-white border-rose-700 border-b-4 shadow-sm"
                  : isLockedForGuest
                  ? "bg-stone-100/90 dark:bg-[#1D2130] text-stone-400 dark:text-stone-500 border-stone-200 dark:border-[#343B54] hover:border-amber-400/70"
                  : "bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/50"
              }`}
            >
              {isLockedForGuest && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>{formatHskLevelLabel(lvl)}</span>
              {!isLockedForGuest && (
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
              )}
            </button>
          );
        })}
      </HorizontalScrollStrip>

      {/* Duolingo-Style Levels (Units) & Winding Circular Sub-Level Path */}
      {loadingProgress ? (
        <div className="space-y-6 max-w-md mx-auto py-4">
          <div className="h-20 rounded-3xl bg-stone-200 dark:bg-[#262B3D] animate-pulse" />
          <div className="flex flex-col items-center gap-8">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className={`w-20 h-20 rounded-full bg-stone-200 dark:bg-[#262B3D] animate-pulse ${
                  ZIGZAG_OFFSETS[i % ZIGZAG_OFFSETS.length]
                }`}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-10 pb-8">
          {unitsForHsk.map((unit, unitIdx) => {
            const theme = UNIT_THEMES[unitIdx % UNIT_THEMES.length];
            const unitCompletedCount = unit.stages.filter(
              (s) => progressMap[`${s.hskLevel}-${s.stageNumber}`]?.completed
            ).length;
            const unitAllDone =
              unit.stages.length > 0 &&
              unitCompletedCount === unit.stages.length;
            const decorVariant = unitIdx % 3;

            return (
              <section
                key={`${unit.hskLevel}-unit-${unit.unitNumber}`}
                className="space-y-7"
              >
                {/* Vibrant 3D Unit Banner Card */}
                <div
                  className={`relative overflow-hidden max-w-xl mx-auto rounded-3xl border-b-4 px-5 py-4 shadow-md ${theme.banner}`}
                >
                  <CloudDecor className="pointer-events-none absolute -top-2 right-12 w-24 h-12 text-white/15" />
                  <CloudDecor className="pointer-events-none absolute -bottom-3 -left-4 w-20 h-10 text-white/10" />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute -bottom-2 right-4 hanzi-font text-6xl font-black text-white/12 leading-none"
                  >
                    {decorVariant === 0 ? "福" : decorVariant === 1 ? "竹" : "乐"}
                  </span>

                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${theme.badge}`}
                        >
                          Level {unit.unitNumber}
                        </span>
                        {unitAllDone && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-300 text-amber-950">
                            <Trophy className="w-3 h-3" />
                            Tuntas!
                          </span>
                        )}
                      </div>
                      <h2 className="text-base sm:text-lg font-extrabold tracking-tight mt-1 truncate">
                        {unit.title}
                      </h2>
                    </div>

                    <div
                      className={`shrink-0 px-3 py-1.5 rounded-2xl text-xs font-extrabold tabular-nums ${theme.badge}`}
                    >
                      {unitCompletedCount}/{unit.stages.length}
                    </div>
                  </div>
                </div>

                {/* Circular Zig-Zag Sub-Level Nodes + Playful Side Decorations */}
                <div className="relative max-w-xl mx-auto flex flex-col items-center gap-7 sm:gap-8 py-3">
                  {/* Subtle center vertical guide */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-10 bottom-10 left-1/2 -translate-x-1/2 w-0.5 border-l-2 border-dashed border-stone-200 dark:border-[#343B54]/80"
                  />

                  {/* Side Scene Decorations (alternating per unit, never blocking nodes) */}
                  {decorVariant === 0 && (
                    <>
                      <div className="pointer-events-none select-none absolute top-8 right-2 sm:right-6 flex flex-col items-center gap-2 opacity-90">
                        <LanternDecor className="w-11 h-16 sm:w-14 sm:h-20 animate-dm-mascot-float" />
                        <HanziCharm hanzi="加油!" accent="rose" className="hidden sm:inline-flex" />
                      </div>
                      <div className="pointer-events-none select-none absolute bottom-12 left-1 sm:left-4 flex flex-col items-center gap-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#262B3D] border border-stone-200 dark:border-[#343B54] text-[10px] font-extrabold text-[#FF5A5F] shadow-xs">
                          Semangat! ✨
                        </span>
                        <MandarinMascot mood="happy" size={64} className="sm:scale-110" />
                      </div>
                      <CloudDecor className="pointer-events-none absolute top-1/2 left-4 w-16 h-8 text-stone-200/70 dark:text-[#343B54]/50 hidden sm:block" />
                    </>
                  )}

                  {decorVariant === 1 && (
                    <>
                      <div className="pointer-events-none select-none absolute top-10 left-2 sm:left-6 flex flex-col items-center gap-2 opacity-90">
                        <BambooDecor className="w-12 h-20 sm:w-16 sm:h-24" />
                        <HanziCharm hanzi="好棒" accent="emerald" className="hidden sm:inline-flex" />
                      </div>
                      <div className="pointer-events-none select-none absolute bottom-10 right-2 sm:right-6 flex flex-col items-center gap-1.5 opacity-95">
                        <TeaCupDecor className="w-12 h-12 sm:w-16 sm:h-16 animate-dm-mascot-float" />
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[10px] font-extrabold text-amber-700 dark:text-amber-300 hidden sm:inline-block">
                          Santai dulu 🍵
                        </span>
                      </div>
                      <CloudDecor className="pointer-events-none absolute top-1/2 right-4 w-16 h-8 text-sky-200/70 dark:text-sky-900/30 hidden sm:block" />
                    </>
                  )}

                  {decorVariant === 2 && (
                    <>
                      <div className="pointer-events-none select-none absolute top-8 left-2 sm:left-6 flex flex-col items-center gap-2 opacity-90">
                        <LanternDecor className="w-11 h-16 sm:w-14 sm:h-20 animate-dm-mascot-float" />
                        <HanziCharm hanzi="继续" accent="violet" className="hidden sm:inline-flex" />
                      </div>
                      <div className="pointer-events-none select-none absolute bottom-10 right-1 sm:right-4 flex flex-col items-center gap-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#262B3D] border border-stone-200 dark:border-[#343B54] text-[10px] font-extrabold text-violet-600 dark:text-violet-300 shadow-xs">
                          Mantap! 🎉
                        </span>
                        <MandarinMascot mood="celebrate" size={64} className="sm:scale-110" />
                      </div>
                      <BambooDecor className="pointer-events-none absolute top-1/2 right-5 w-12 h-20 opacity-60 hidden sm:block" />
                    </>
                  )}

                  {unit.stages.map((stage, subIdx) => {
                    const nodeKey = `${stage.hskLevel}-${stage.stageNumber}`;
                    const prog = progressMap[nodeKey];
                    const unlocked = isStageUnlocked(
                      stage.hskLevel,
                      stage.stageNumber
                    );
                    const completed = Boolean(prog?.completed);
                    const isCurrentNext = unlocked && !completed;
                    const isPopoverOpen = selectedNodeKey === nodeKey;
                    const subNum = stage.subLevelNumber ?? subIdx + 1;
                    const offsetClass =
                      ZIGZAG_OFFSETS[subIdx % ZIGZAG_OFFSETS.length];

                    return (
                      <div
                        key={nodeKey}
                        className="relative z-10 w-full flex flex-col items-center"
                      >
                        {/* Positioned Circular Node */}
                        <div
                          className={`relative flex flex-col items-center transition-transform ${offsetClass}`}
                        >
                          {/* Floating "MULAI" bubble on the active next sub-level */}
                          {isCurrentNext && !isPopoverOpen && (
                            <div
                              className={`mb-2 px-3 py-1 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] shadow-md text-[11px] font-extrabold tracking-wide animate-bounce ${theme.bubbleText}`}
                            >
                              MULAI
                            </div>
                          )}

                          <div className="relative">
                            {/* Soft glowing halo behind active node */}
                            {isCurrentNext && (
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute -inset-3 rounded-full bg-[#FF5A5F]/20 dark:bg-[#FF5A5F]/25 blur-xl animate-pulse"
                              />
                            )}

                            {/* Duolingo 3D Circular Button */}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedNodeKey((prev) =>
                                  prev === nodeKey ? null : nodeKey
                                )
                              }
                              aria-expanded={isPopoverOpen}
                              aria-label={`Level ${unit.unitNumber} Sub-level ${subNum}: ${stage.title}`}
                              className={`relative w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-full border-b-[6px] flex items-center justify-center font-extrabold text-xl transition-all cursor-pointer active:border-b-0 active:translate-y-1.5 ${
                                !unlocked
                                  ? "bg-stone-200 dark:bg-[#2A3045] border-stone-300 dark:border-[#1B1F2E] text-stone-400 dark:text-stone-500"
                                  : completed
                                  ? "bg-emerald-500 border-emerald-700 text-white shadow-lg shadow-emerald-500/20 hover:brightness-105"
                                  : `${theme.nodeActive} shadow-lg ring-8 ${theme.ring} hover:brightness-105`
                              }`}
                            >
                              {!unlocked ? (
                                <Lock className="w-6 h-6" />
                              ) : completed ? (
                                <Check className="w-8 h-8 stroke-[3]" />
                              ) : (
                                <Sparkles className="w-8 h-8 stroke-[2.2]" />
                              )}
                            </button>

                            {/* Floating Star Pill on Completed Nodes */}
                            {completed && (prog?.stars ?? 0) > 0 && (
                              <span className="pointer-events-none absolute -bottom-1 -right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 border-2 border-white dark:border-[#1E2230] text-[10px] font-extrabold shadow-xs tabular-nums">
                                <Star className="w-2.5 h-2.5 fill-amber-950 text-amber-950" />
                                {prog?.stars}
                              </span>
                            )}
                          </div>

                          {/* Sub-level Label under Circle */}
                          <span className="mt-2.5 text-xs sm:text-sm font-extrabold text-stone-800 dark:text-stone-100 text-center max-w-[165px] sm:max-w-[190px] leading-snug">
                            {stage.title}
                          </span>
                        </div>

                        {/* Centered Duolingo-Style Node Popover Card */}
                        {isPopoverOpen && (
                          <div className="mt-3 w-full max-w-xs sm:max-w-sm rounded-3xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] shadow-2xl p-4 space-y-3 text-left">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                                    Level {unit.unitNumber} · Sub-level {subNum}
                                  </span>
                                  {!completed && unlocked && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-sky-600 dark:text-sky-400">
                                      <Gem className="w-3 h-3 fill-sky-400/30" />
                                      +15
                                    </span>
                                  )}
                                </div>
                                <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100 leading-snug mt-0.5">
                                  {stage.title}
                                </h3>
                                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                                  {stage.subtitle}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedNodeKey(null)}
                                aria-label="Tutup"
                                className="p-1 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer shrink-0"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between text-[11px] font-bold text-stone-400 pt-1 border-t border-stone-100 dark:border-[#343B54]">
                              <span>{stage.questions.length} soal</span>
                              <span>
                                {completed
                                  ? `Terbaik: ${prog?.best_score ?? 0}/${stage.questions.length}`
                                  : unlocked
                                  ? "Siap dimainkan"
                                  : "Terkunci"}
                              </span>
                            </div>

                            {unlocked ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedNodeKey(null);
                                  startStage(stage);
                                }}
                                className={`w-full py-2.5 px-4 rounded-2xl text-xs sm:text-sm font-extrabold border-b-4 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                                  completed
                                    ? "bg-emerald-500 hover:bg-emerald-400 border-emerald-700 text-white"
                                    : `${theme.nodeActive} hover:brightness-105`
                                }`}
                              >
                                <span>
                                  {completed ? "Ulangi Latihan" : "Mulai Latihan"}
                                </span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            ) : isGuest ? (
                              <Link
                                href="/login"
                                className="w-full py-2.5 px-4 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all flex items-center justify-center gap-1.5"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                Masuk untuk Membuka Level Ini
                              </Link>
                            ) : (
                              <div className="w-full py-2.5 px-4 rounded-2xl bg-stone-100 dark:bg-[#1D2130] text-stone-500 dark:text-stone-400 text-xs font-extrabold text-center flex items-center justify-center gap-1.5">
                                <Lock className="w-3.5 h-3.5" />
                                Selesaikan tahap sebelumnya dulu
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Decorated Coming Soon Teaser */}
          <div className="max-w-md mx-auto pt-2">
            <div className="relative overflow-hidden rounded-3xl border-2 border-dashed border-stone-200 dark:border-[#343B54] bg-gradient-to-br from-amber-50/60 via-white to-rose-50/60 dark:from-[#1D2130]/90 dark:via-[#23283A]/90 dark:to-[#2A2233]/80 px-5 py-6 text-center space-y-2 shadow-xs">
              <CloudDecor className="pointer-events-none absolute -top-2 -left-3 w-20 h-10 text-amber-200/50 dark:text-white/[0.04]" />
              <LanternDecor className="pointer-events-none absolute -top-2 right-3 w-9 h-14 opacity-75" />
              <div className="relative z-10 w-11 h-11 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-500 flex items-center justify-center shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <p className="relative z-10 text-sm font-extrabold text-stone-800 dark:text-stone-100">
                Level selanjutnya segera hadir!
              </p>
              <p className="relative z-10 text-xs text-stone-500 dark:text-stone-400">
                Materi &amp; soal baru sedang kami siapkan bersama Xiao Bao.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
