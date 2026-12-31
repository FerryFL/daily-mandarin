"use client";

import React, { useState, useRef, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import {
  HybridVideoPlayer,
  type HybridPlayerHandle,
} from "@/components/HybridVideoPlayer";
import { WordDetailModal } from "@/components/WordDetailModal";
import { HskBadge } from "@/components/HskBadge";
import { HorizontalScrollStrip } from "@/components/HorizontalScrollStrip";
import { useAuth } from "@/components/AuthProvider";
import { useGamification } from "@/components/GamificationProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import {
  analyzeVideoHsk,
  formatTime,
  getWordHskLevel,
  resolveTokenForVersion,
} from "@/lib/mandarin/processor";
import { speakMandarin } from "@/lib/mandarin/tts";
import {
  HSK_COLORS,
  type CaptionToken,
  type MandarinCaption,
  type MandarinSection,
  type MandarinVideo,
} from "@/types/mandarin";

interface VideoLearnerProps {
  video: MandarinVideo;
  sections: MandarinSection[];
  captions: MandarinCaption[];
  initialTime?: number;
}

export function VideoLearner({
  video,
  sections,
  captions,
  initialTime = 0,
}: VideoLearnerProps) {
  const { user } = useAuth();
  const { recordActivity } = useGamification();
  const { hskVersion, lang, t } = usePreferences();
  const isEn = lang === "en";
  const toast = useToast();
  const playerRef = useRef<HybridPlayerHandle | null>(null);
  const stickyVideoRef = useRef<HTMLDivElement | null>(null);
  const mobileDockRef = useRef<HTMLDivElement | null>(null);
  const captionListRef = useRef<HTMLDivElement | null>(null);
  const captionRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevAutoScrollKeyRef = useRef<string | null>(null);
  const isPlayingRef = useRef(false);
  const watchedSecondsRef = useRef(0);
  const videoActivitySentRef = useRef(false);

  const clipStart = Math.max(0, Number(video.clip_start_seconds) || 0);
  const clipEnd =
    video.clip_end_seconds != null ? Number(video.clip_end_seconds) : null;
  const effectiveInitialTime = Math.max(clipStart, initialTime);

  const [currentTime, setCurrentTime] = useState(effectiveInitialTime);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(0.75);

  // Caption display settings
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [autoPauseSection, setAutoPauseSection] = useState(true);
  const [sectionGrouping, setSectionGrouping] = useState<
    "default" | 10 | 20 | "all"
  >("default");

  const effectiveSections = useMemo<MandarinSection[]>(() => {
    if (sectionGrouping === "default") return sections;
    if (captions.length === 0) return sections;

    if (sectionGrouping === "all") {
      const start = Math.max(clipStart, captions[0].start_time);
      const lastCapEnd = captions[captions.length - 1].end_time;
      const end = clipEnd !== null ? Math.min(clipEnd, lastCapEnd) : lastCapEnd;
      return [
        {
          id: "sec-all",
          video_id: video.id,
          section_order: 1,
          title: isEn ? "Full Video" : "Semua",
          start_time: start,
          end_time: Math.max(start + 0.5, end),
        },
      ];
    }

    const size = sectionGrouping;
    const grouped: MandarinSection[] = [];
    for (let i = 0; i < captions.length; i += size) {
      const chunk = captions.slice(i, i + size);
      const order = grouped.length + 1;
      grouped.push({
        id: `sec-group-${size}-${order}`,
        video_id: video.id,
        section_order: order,
        title: `Section ${order}`,
        start_time: chunk[0].start_time,
        end_time: chunk[chunk.length - 1].end_time,
      });
    }
    return grouped;
  }, [sectionGrouping, sections, captions, clipStart, clipEnd, video.id, isEn]);

  // Active section & auto-pause review state
  const [selectedSectionIdx, setSelectedSectionIdx] = useState(() => {
    if (initialTime > 0 && sections.length > 0) {
      const idx = sections.findIndex(
        (s) => initialTime >= s.start_time && initialTime < s.end_time
      );
      return idx >= 0 ? idx : 0;
    }
    return 0;
  });

  const handleChangeSectionGrouping = (
    nextGrouping: "default" | 10 | 20 | "all"
  ) => {
    if (nextGrouping === sectionGrouping) return;
    setSectionGrouping(nextGrouping);
    setSectionCompletedIdx(null);
    lastAutoPausedSectionRef.current = null;

    if (nextGrouping === "all") {
      setSelectedSectionIdx(0);
      return;
    }
    if (nextGrouping === "default") {
      const idx = sections.findIndex(
        (s) => currentTime >= s.start_time && currentTime < s.end_time
      );
      setSelectedSectionIdx(idx >= 0 ? idx : 0);
      return;
    }
    const capIdx = captions.findIndex(
      (c) => currentTime >= c.start_time && currentTime < c.end_time
    );
    setSelectedSectionIdx(capIdx >= 0 ? Math.floor(capIdx / nextGrouping) : 0);
  };
  const [sectionCompletedIdx, setSectionCompletedIdx] = useState<number | null>(
    null
  );
  const lastAutoPausedSectionRef = useRef<number | null>(null);

  // Selected word modal state
  const [selectedWord, setSelectedWord] = useState<{
    token: CaptionToken;
    caption: MandarinCaption | null;
  } | null>(null);

  // Bookmarks state
  const [bookmarkedWords, setBookmarkedWords] = useState<Set<string>>(new Set());
  const [isVideoBookmarked, setIsVideoBookmarked] = useState(false);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);

  const showToast = useCallback(
    (msg: string) => {
      toast.success(msg);
    },
    [toast]
  );

  const speakSentence = (text: string) => {
    speakMandarin(text, 0.92);
  };

  useEffect(() => {
    if (!user) {
      setBookmarkedWords(new Set());
      setIsVideoBookmarked(false);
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

    fetch("/api/bookmarks/videos")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((json) => {
        if (Array.isArray(json.data)) {
          setIsVideoBookmarked(
            json.data.some(
              (row: { video_id: string }) => row.video_id === video.id
            )
          );
        }
      })
      .catch(() => {});
  }, [user, video.id]);

  const resolvedVideoHsk = useMemo(() => {
    if (captions.length === 0) {
      return {
        level: video.hsk_level,
        maxLevel: video.hsk_level_max ?? null,
      };
    }
    const analysis = analyzeVideoHsk(captions, hskVersion);
    const [minLvl, maxLvl] = analysis.suggestedRange;
    return {
      level: minLvl,
      maxLevel: maxLvl > minLvl ? maxLvl : null,
    };
  }, [captions, hskVersion, video.hsk_level, video.hsk_level_max]);

  const activeSection = effectiveSections[selectedSectionIdx] ?? effectiveSections[0] ?? null;
  const sectionCaptions = useMemo(() => {
    if (!activeSection || sectionGrouping === "all") return captions;
    if (typeof sectionGrouping === "number") {
      const start = selectedSectionIdx * sectionGrouping;
      return captions.slice(start, start + sectionGrouping);
    }
    const byId = captions.filter((c) => c.section_id === activeSection.id);
    if (byId.length > 0) return byId;
    return captions.filter(
      (c) =>
        c.start_time >= activeSection.start_time - 0.1 &&
        c.start_time < activeSection.end_time
    );
  }, [activeSection, captions, sectionGrouping, selectedSectionIdx]);

  const activeCaption = useMemo(() => {
    const exact = captions.find(
      (c, i) =>
        currentTime >= c.start_time &&
        (currentTime < c.end_time ||
          (i === captions.length - 1 && currentTime <= c.end_time + 0.5))
    );
    if (exact) return exact;

    if (sectionCompletedIdx !== null && sectionCaptions.length > 0) {
      return sectionCaptions[sectionCaptions.length - 1];
    }

    if (
      sectionCaptions.length > 0 &&
      currentTime <= (activeSection?.start_time ?? 0) + 0.2
    ) {
      return sectionCaptions[0];
    }

    return null;
  }, [captions, currentTime, sectionCompletedIdx, sectionCaptions, activeSection]);

  const sectionProgress = useMemo(() => {
    if (!activeSection) return 0;
    const span = Math.max(0.1, activeSection.end_time - activeSection.start_time);
    const pct = ((currentTime - activeSection.start_time) / span) * 100;
    return Math.min(100, Math.max(0, pct));
  }, [activeSection, currentTime]);

  // Real-time word-by-word highlight inside active caption
  const activeTokenIdx = useMemo(() => {
    if (!activeCaption) return -1;
    if (
      currentTime < activeCaption.start_time ||
      currentTime > activeCaption.end_time
    ) {
      return -1;
    }

    const tokens = activeCaption.tokens;
    if (!tokens || tokens.length === 0) return -1;

    const weights = tokens.map((tok) =>
      tok.is_punctuation ? 0 : Math.max(1, Array.from(tok.text).length)
    );
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    if (totalWeight <= 0) return -1;

    const span = Math.max(0.1, activeCaption.end_time - activeCaption.start_time);
    const progress = Math.min(
      0.999,
      Math.max(0, (currentTime - activeCaption.start_time) / span)
    );
    const targetPos = progress * totalWeight;

    let acc = 0;
    for (let i = 0; i < tokens.length; i++) {
      if (weights[i] === 0) continue;
      acc += weights[i];
      if (targetPos < acc) return i;
    }

    for (let i = tokens.length - 1; i >= 0; i--) {
      if (weights[i] > 0) return i;
    }
    return -1;
  }, [activeCaption, currentTime]);

  const handlePlayStateChange = useCallback((playing: boolean) => {
    isPlayingRef.current = playing;
    setIsPlaying(playing);
  }, []);

  // Auto-scroll to keep the active caption line visible (especially on mobile between sticky video & bottom dock)
  useEffect(() => {
    const activeId = activeCaption?.id ?? null;
    const scrollKey = `${selectedSectionIdx}:${activeId ?? ""}`;

    // Skip auto-scroll on initial mount so the page opens cleanly at the top
    if (prevAutoScrollKeyRef.current === null) {
      prevAutoScrollKeyRef.current = scrollKey;
      return;
    }
    if (prevAutoScrollKeyRef.current === scrollKey || !activeId) {
      return;
    }
    prevAutoScrollKeyRef.current = scrollKey;

    const rafId = window.requestAnimationFrame(() => {
      const rowEl = captionRowRefs.current.get(activeId);
      if (!rowEl) return;

      const listEl = captionListRef.current;
      const isInnerScrollable =
        listEl != null &&
        listEl.scrollHeight > listEl.clientHeight + 4 &&
        window.getComputedStyle(listEl).overflowY !== "visible";

      if (isInnerScrollable && listEl) {
        const listRect = listEl.getBoundingClientRect();
        const rowRect = rowEl.getBoundingClientRect();
        const isAbove = rowRect.top < listRect.top + 8;
        const isBelow = rowRect.bottom > listRect.bottom - 8;
        if (isAbove || isBelow) {
          const offsetWithinList = rowRect.top - listRect.top + listEl.scrollTop;
          listEl.scrollTo({
            top: Math.max(0, offsetWithinList - 12),
            behavior: "smooth",
          });
        }
        return;
      }

      // Mobile / window-scroll layout: keep row between sticky video player and fixed bottom dock
      const stickyBottom =
        stickyVideoRef.current?.getBoundingClientRect().bottom ?? 66;
      const dockRect = mobileDockRef.current?.getBoundingClientRect();
      const dockTop =
        dockRect && dockRect.height > 0 ? dockRect.top : window.innerHeight;

      const topBound = Math.max(0, stickyBottom) + 10;
      const bottomBound = Math.max(topBound + 60, dockTop - 10);
      const rowRect = rowEl.getBoundingClientRect();

      if (rowRect.top < topBound || rowRect.bottom > bottomBound) {
        const delta = rowRect.top - topBound;
        window.scrollBy({ top: delta, behavior: "smooth" });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [activeCaption?.id, selectedSectionIdx]);

  // Track active watch time and award daily video streak/gems after 45s
  useEffect(() => {
    watchedSecondsRef.current = 0;
    videoActivitySentRef.current = false;
  }, [video.id]);

  useEffect(() => {
    if (!user || !isPlaying || videoActivitySentRef.current) return;
    const timer = window.setInterval(() => {
      if (!isPlayingRef.current || videoActivitySentRef.current) return;
      watchedSecondsRef.current += 1;
      if (watchedSecondsRef.current >= 45) {
        videoActivitySentRef.current = true;
        recordActivity("video", {
          videoId: video.id,
          watchedSeconds: watchedSecondsRef.current,
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [user, isPlaying, video.id, recordActivity]);

  // Also trigger video activity if user finishes a video section
  useEffect(() => {
    if (!user || sectionCompletedIdx === null || videoActivitySentRef.current) {
      return;
    }
    videoActivitySentRef.current = true;
    recordActivity("video", {
      videoId: video.id,
      completedSection: sectionCompletedIdx,
    });
  }, [user, sectionCompletedIdx, video.id, recordActivity]);

  const handleTimeUpdate = useCallback(
    (time: number) => {
      if (clipStart > 0 && time < clipStart - 0.5 && isPlayingRef.current) {
        playerRef.current?.seekTo(clipStart, true);
        return;
      }
      if (clipEnd !== null && time >= clipEnd - 0.1 && isPlayingRef.current) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        playerRef.current?.pause();
        setCurrentTime(clipEnd);
        return;
      }

      setCurrentTime(time);

      if (effectiveSections.length === 0) return;

      if (
        autoPauseSection &&
        sectionGrouping !== "all" &&
        activeSection &&
        isPlayingRef.current
      ) {
        if (
          time >= activeSection.end_time - 0.1 &&
          time <= activeSection.end_time + 1.5 &&
          lastAutoPausedSectionRef.current !== selectedSectionIdx
        ) {
          lastAutoPausedSectionRef.current = selectedSectionIdx;
          isPlayingRef.current = false;
          setIsPlaying(false);
          playerRef.current?.pause();
          setSectionCompletedIdx(selectedSectionIdx);
          return;
        }
      }

      const matchingIdx = effectiveSections.findIndex(
        (s) => time >= s.start_time && time < s.end_time
      );
      if (
        matchingIdx !== -1 &&
        matchingIdx !== selectedSectionIdx &&
        sectionCompletedIdx === null
      ) {
        setSelectedSectionIdx(matchingIdx);
        lastAutoPausedSectionRef.current = null;
      }
    },
    [
      effectiveSections,
      autoPauseSection,
      sectionGrouping,
      activeSection,
      selectedSectionIdx,
      sectionCompletedIdx,
      clipStart,
      clipEnd,
    ]
  );

  const handleSelectSection = useCallback(
    (idx: number, autoPlay = true) => {
      const sec = effectiveSections[idx];
      if (!sec) return;
      setSelectedSectionIdx(idx);
      setSectionCompletedIdx(null);
      lastAutoPausedSectionRef.current = null;
      playerRef.current?.seekTo(sec.start_time, autoPlay);
    },
    [effectiveSections]
  );

  const handleReplaySection = useCallback(() => {
    if (!activeSection) {
      playerRef.current?.seekTo(clipStart, true);
      return;
    }
    setSectionCompletedIdx(null);
    lastAutoPausedSectionRef.current = null;
    playerRef.current?.seekTo(activeSection.start_time, true);
  }, [activeSection, clipStart]);

  // If the current section just finished and paused, pressing Play advances to the next section
  // (or replays if already on the last section)
  const handlePlayRequest = useCallback((): boolean => {
    const isAtSectionEnd =
      activeSection != null &&
      (sectionCompletedIdx !== null ||
        (autoPauseSection && currentTime >= activeSection.end_time - 0.25));

    if (isAtSectionEnd) {
      if (selectedSectionIdx + 1 < effectiveSections.length) {
        handleSelectSection(selectedSectionIdx + 1, true);
      } else {
        handleReplaySection();
      }
      return true;
    }

    if (clipEnd !== null && currentTime >= clipEnd - 0.25) {
      setSectionCompletedIdx(null);
      lastAutoPausedSectionRef.current = null;
      playerRef.current?.seekTo(clipStart, true);
      return true;
    }

    return false;
  }, [
    activeSection,
    sectionCompletedIdx,
    autoPauseSection,
    currentTime,
    selectedSectionIdx,
    effectiveSections.length,
    clipEnd,
    clipStart,
    handleSelectSection,
    handleReplaySection,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      playerRef.current?.pause();
    } else if (!handlePlayRequest()) {
      playerRef.current?.play();
    }
  }, [isPlaying, handlePlayRequest]);

  // Music-player style Previous / Next (steps through captions, or switches sections cleanly)
  const handlePrev = () => {
    if (sectionCaptions.length > 0 && activeCaption) {
      const idx = sectionCaptions.findIndex((c) => c.id === activeCaption.id);
      if (idx > 0) {
        setSectionCompletedIdx(null);
        lastAutoPausedSectionRef.current = null;
        playerRef.current?.seekTo(sectionCaptions[idx - 1].start_time, true);
        return;
      }
    }
    if (selectedSectionIdx > 0) {
      handleSelectSection(selectedSectionIdx - 1, true);
    } else if (activeSection) {
      handleReplaySection();
    }
  };

  const handleNext = () => {
    if (sectionCaptions.length > 0 && activeCaption) {
      const idx = sectionCaptions.findIndex((c) => c.id === activeCaption.id);
      if (idx >= 0 && idx + 1 < sectionCaptions.length) {
        setSectionCompletedIdx(null);
        lastAutoPausedSectionRef.current = null;
        playerRef.current?.seekTo(sectionCaptions[idx + 1].start_time, true);
        return;
      }
    }
    if (selectedSectionIdx + 1 < effectiveSections.length) {
      handleSelectSection(selectedSectionIdx + 1, true);
    }
  };

  const handleWordClick = (token: CaptionToken, caption: MandarinCaption) => {
    if (token.is_punctuation || !token.text.trim()) return;
    playerRef.current?.pause();
    setSelectedWord({ token, caption });
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    playerRef.current?.setPlaybackRate(rate);
  };

  const handleToggleWordBookmark = async (
    token: CaptionToken,
    caption: MandarinCaption | null
  ) => {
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
          showToast(`"${token.text}" ${t.toastWordRemoved}`);
        }
      } else {
        const resolved = resolveTokenForVersion(token, hskVersion);
        const res = await fetch("/api/bookmarks/words", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hanzi: resolved.text,
            pinyin: resolved.pinyin,
            meaning_id: resolved.meaning_id || "-",
            meaning_en: resolved.meaning_en || null,
            hsk_level: resolved.hsk_level,
            chars: resolved.chars ?? [],
            context_sentence: caption?.hanzi ?? null,
            context_pinyin: caption?.pinyin ?? null,
            context_meaning_id: caption?.meaning_id ?? null,
            context_meaning_en: caption?.meaning_en ?? null,
            video_id: video.id,
            video_title: video.title,
            timestamp_seconds: caption?.start_time ?? currentTime,
          }),
        });
        if (res.ok) {
          setBookmarkedWords((prev) => new Set(prev).add(token.text));
          showToast(`"${token.text}" ${t.toastWordSaved}`);
          recordActivity("bookmark", { hanzi: token.text, videoId: video.id });
        }
      }
    } finally {
      setBookmarkLoading(false);
    }
  };

  const handleToggleVideoBookmark = async () => {
    if (!user) {
      showToast(t.toastLoginToSaveVideo);
      return;
    }

    if (isVideoBookmarked) {
      const res = await fetch(
        `/api/bookmarks/videos?videoId=${encodeURIComponent(video.id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setIsVideoBookmarked(false);
        showToast(t.toastVideoRemoved);
      }
    } else {
      const res = await fetch("/api/bookmarks/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_id: video.id }),
      });
      if (res.ok) {
        setIsVideoBookmarked(true);
        showToast(t.toastVideoSaved);
      }
    }
  };

  // Shared Music-Player Control Deck content (used inline on Desktop, and fixed bottom dock on Mobile)
  const renderMusicPlayerDeck = (isMobileDock: boolean) => (
    <div
      className={
        isMobileDock
          ? "bg-white/95 dark:bg-[#23283A]/95 backdrop-blur-lg border-t-2 border-stone-200 dark:border-[#343B54] shadow-[0_-8px_30px_rgba(0,0,0,0.22)] px-4 pt-2.5 pb-5 space-y-3"
          : "bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-3.5 shadow-sm"
      }
    >
      {/* Slim Section Progress Bar */}
      {activeSection && (
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] font-extrabold text-stone-600 dark:text-stone-300 truncate max-w-[130px]">
            {activeSection.title}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-stone-200 dark:bg-[#1D2130] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#FF5A5F] transition-all duration-150"
              style={{ width: `${sectionProgress}%` }}
            />
          </div>
          <span className="text-[10px] font-mono font-bold text-stone-400 tabular-nums shrink-0">
            {formatTime(currentTime)} / {formatTime(activeSection.end_time)}
          </span>
        </div>
      )}

      {/* Main Music-Player Transport Row */}
      <div className="flex items-center justify-between gap-2 py-1">
        {/* Left: Speed Selector */}
        <select
          value={playbackRate}
          onChange={(e) => handleRateChange(Number(e.target.value))}
          aria-label="Kecepatan putar"
          className="px-2.5 py-2 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-xs font-extrabold focus:outline-none cursor-pointer"
        >
          <option value={0.5}>0.5x</option>
          <option value={0.75}>0.75x</option>
          <option value={1}>1.0x</option>
          <option value={1.25}>1.25x</option>
        </select>

        {/* Center: Prev · BIG Play/Pause · Next */}
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={handlePrev}
            title="Kalimat / Section sebelumnya"
            className="p-2.5 rounded-2xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] active:scale-95 transition-all cursor-pointer"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? t.pause : t.play}
            className="w-14 h-14 rounded-full bg-[#FF5A5F] text-white border-b-4 border-rose-800 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-lg flex items-center justify-center cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-current" />
            ) : (
              <Play className="w-6 h-6 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleNext}
            title="Kalimat / Section berikutnya"
            className="p-2.5 rounded-2xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] active:scale-95 transition-all cursor-pointer"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
        </div>

        {/* Right: Replay Section */}
        <button
          type="button"
          onClick={handleReplaySection}
          title="Ulangi section ini"
          className="p-2.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Secondary Caption Display Toggles */}
      <div className="flex items-center justify-center gap-2 flex-wrap pt-0.5">
        <button
          type="button"
          onClick={() => setShowPinyin((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-extrabold border transition-colors cursor-pointer ${
            showPinyin
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
              : "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-400"
          }`}
        >
          {showPinyin ? (
            <Eye className="w-3 h-3" />
          ) : (
            <EyeOff className="w-3 h-3" />
          )}
          {t.pinyin}
        </button>

        <button
          type="button"
          onClick={() => setShowTranslation((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-extrabold border transition-colors cursor-pointer ${
            showTranslation
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
              : "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-400"
          }`}
        >
          {showTranslation ? (
            <Eye className="w-3 h-3" />
          ) : (
            <EyeOff className="w-3 h-3" />
          )}
          {t.meaning}
        </button>

        <button
          type="button"
          onClick={() => setAutoPauseSection((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-extrabold border transition-colors cursor-pointer ${
            autoPauseSection
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
              : "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-400"
          }`}
        >
          {t.autoPause}
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-8 space-y-5">
      {/* Top Breadcrumb & Video Meta */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.backHome}
          </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100">
              {video.title}
            </h1>
            <HskBadge
              level={resolvedVideoHsk.level}
              maxLevel={resolvedVideoHsk.maxLevel}
              size="sm"
            />
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-stone-200/80 dark:bg-[#262B3D] text-stone-700 dark:text-stone-300">
              {video.category}
            </span>
            {video.series && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] border border-rose-200/80 dark:border-rose-900/60">
                {video.series}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleVideoBookmark}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-extrabold border-2 border-b-4 active:border-b-2 active:translate-y-0.5 transition-all cursor-pointer self-start sm:self-auto ${
            isVideoBookmarked
              ? "bg-amber-100 dark:bg-amber-900/40 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200"
              : "bg-white dark:bg-[#262B3D] border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60"
          }`}
        >
          {isVideoBookmarked ? (
            <>
              <BookmarkCheck className="w-4 h-4" />
              {t.videoSaved}
            </>
          ) : (
            <>
              <Bookmark className="w-4 h-4 text-[#FF5A5F]" />
              {t.saveVideo}
            </>
          )}
        </button>
      </div>

      {/* Main Responsive Layout: 1-Col on Mobile (sticky video above captions), 2-Col Studio on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Custom Video Player + Horizontal Section Picker + Desktop Music-Player Deck */}
        <div className="contents lg:block lg:col-span-7 lg:space-y-4">
          {/* Custom Video Player (sticky on mobile so video stays visible while scrolling captions) */}
          <div
            ref={stickyVideoRef}
            className="sticky top-[72px] z-30 -mx-4 px-4 sm:-mx-6 sm:px-6 pt-2 pb-2 bg-[#F8F7F5]/95 dark:bg-[#1E2230]/95 backdrop-blur-md lg:static lg:z-auto lg:mx-0 lg:p-0 lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none"
          >
            <div className="rounded-3xl overflow-hidden border-4 border-white dark:border-[#3A415A] shadow-xl bg-stone-950">
              <HybridVideoPlayer
                ref={playerRef}
                sourceType={video.source_type}
                videoUrl={video.video_url}
                youtubeId={video.youtube_id}
                onTimeUpdate={handleTimeUpdate}
                onPlayStateChange={handlePlayStateChange}
                onPlayRequest={handlePlayRequest}
                initialTime={effectiveInitialTime}
                initialPlaybackRate={0.75}
                customControls={true}
                clipStart={clipStart}
                clipEnd={clipEnd}
              />
            </div>
          </div>

          {/* Horizontal Scrollable Section Picker + Grouping Mode (4 / 10 / 20 / Semua) */}
          {effectiveSections.length > 0 && (
            <div className="bg-white dark:bg-[#262B3D] rounded-2xl border-2 border-stone-200 dark:border-[#343B54] px-3.5 py-2.5 space-y-2 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  {t.chooseSection} ({effectiveSections.length})
                </span>

                <div className="flex flex-wrap items-center gap-1 bg-stone-100 dark:bg-[#1D2130] p-1 rounded-2xl border border-stone-200/80 dark:border-[#343B54]">
                  {(
                    [
                      { key: "default", label: isEn ? "4 lines" : "4 baris" },
                      { key: 10, label: isEn ? "10 lines" : "10 baris" },
                      { key: 20, label: isEn ? "20 lines" : "20 baris" },
                      { key: "all", label: isEn ? "All" : "Semua" },
                    ] as const
                  ).map((opt) => {
                    const active = sectionGrouping === opt.key;
                    return (
                      <button
                        key={String(opt.key)}
                        type="button"
                        onClick={() => handleChangeSectionGrouping(opt.key)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-[#FF5A5F] text-white shadow-xs"
                            : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {sectionGrouping !== "all" ? (
                <HorizontalScrollStrip scrollClassName="flex flex-nowrap items-center gap-2 pb-1">
                  {effectiveSections.map((sec, idx) => {
                    const isActive = idx === selectedSectionIdx;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => handleSelectSection(idx, true)}
                        className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-2xl text-xs font-extrabold transition-all cursor-pointer border-b-3 active:border-b-0 active:translate-y-0.5 ${
                          isActive
                            ? "bg-[#FF5A5F] text-white border-rose-700 shadow-xs"
                            : "bg-[#F8F7F5] dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#3A415A] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60"
                        }`}
                      >
                        <span>{sec.title}</span>
                        <span
                          className={`ml-1.5 text-[10px] font-bold ${
                            isActive ? "text-rose-100" : "text-stone-400"
                          }`}
                        >
                          {formatTime(sec.start_time)}–{formatTime(sec.end_time)}
                        </span>
                      </button>
                    );
                  })}
                </HorizontalScrollStrip>
              ) : (
                <p className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  {isEn
                    ? `Watching full video (${captions.length} lines) continuously without section pauses.`
                    : `Mode nonton penuh (${captions.length} kalimat) — jalan terus tanpa jeda antar section.`}
                </p>
              )}
            </div>
          )}

          {/* Desktop Inline Music-Player Deck */}
          <div className="hidden lg:block">{renderMusicPlayerDeck(false)}</div>
        </div>

        {/* Right Column (Desktop) / Below Section Picker (Mobile): Unified All-Lines Section Captions */}
        <div className="lg:col-span-5 space-y-3">
          {/* Unified Section Captions Card (All lines of active section, Spotify-Lyrics style) */}
          <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] overflow-hidden shadow-sm flex flex-col lg:max-h-[680px]">
            <div className="px-4 py-3 border-b-2 border-stone-200 dark:border-[#343B54] bg-stone-50/80 dark:bg-[#1D2130] flex items-center justify-between shrink-0">
              <span className="text-xs font-extrabold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                Caption {activeSection ? `· ${activeSection.title}` : ""}
              </span>
              <span className="text-[11px] font-bold text-stone-400">
                Klik Hanzi untuk arti · {sectionCaptions.length} baris
              </span>
            </div>

            <div
              ref={captionListRef}
              className="divide-y divide-stone-100 dark:divide-[#343B54] flex-1 min-h-0 lg:overflow-y-auto"
            >
              {sectionCaptions.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-400">
                  {t.noCaptionsInSection}
                </div>
              ) : (
                sectionCaptions.map((cap) => {
                  const isCurrent = activeCaption?.id === cap.id;
                  return (
                    <div
                      key={cap.id}
                      ref={(el) => {
                        if (el) {
                          captionRowRefs.current.set(cap.id, el);
                        } else {
                          captionRowRefs.current.delete(cap.id);
                        }
                      }}
                      className={`p-4 transition-all ${
                        isCurrent
                          ? "bg-rose-50/80 dark:bg-rose-950/35 border-l-4 border-l-[#FF5A5F]"
                          : "hover:bg-stone-50 dark:hover:bg-[#1D2130]/50 border-l-4 border-l-transparent"
                      }`}
                    >
                      {/* Line Header: Jump Timestamp + Listen TTS */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSectionCompletedIdx(null);
                              lastAutoPausedSectionRef.current = null;
                              playerRef.current?.seekTo(cap.start_time, true);
                            }}
                            className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                              isCurrent
                                ? "bg-[#FF5A5F] text-white"
                                : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:text-[#FF5A5F]"
                            }`}
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                            {formatTime(cap.start_time)}
                          </button>
                          <button
                            type="button"
                            onClick={() => speakSentence(cap.hanzi)}
                            title={t.listenSentence}
                            className="p-1 rounded-full text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-[10px] font-bold text-stone-400">
                          #{cap.line_order}
                        </span>
                      </div>

                      {/* Compact Clickable Hanzi Tokens with Real-Time Red Highlight */}
                      <div className="flex flex-wrap items-end gap-x-0.5 gap-y-1">
                        {(cap.tokens.length > 0
                          ? cap.tokens
                          : [
                              {
                                text: cap.hanzi,
                                pinyin: cap.pinyin,
                                meaning_id: cap.meaning_id,
                                meaning_en: cap.meaning_en ?? "",
                                hsk_level: null,
                              },
                            ]
                        ).map((tok, tIdx) => {
                          if (tok.is_punctuation) {
                            return (
                              <span
                                key={tIdx}
                                className="text-lg sm:text-xl text-stone-400 hanzi-font pb-0.5"
                              >
                                {tok.text}
                              </span>
                            );
                          }

                          const saved = bookmarkedWords.has(tok.text);
                          const isSpokenNow =
                            isCurrent && tIdx === activeTokenIdx;
                          const resolvedTokLevel = getWordHskLevel(
                            tok.text,
                            hskVersion,
                            tok.hsk_level
                          );
                          const hskStyle = resolvedTokLevel
                            ? HSK_COLORS[resolvedTokLevel]
                            : null;

                          return (
                            <button
                              key={tIdx}
                              type="button"
                              onClick={() => handleWordClick(tok, cap)}
                              className={`group flex flex-col items-center px-1 py-0.5 rounded-xl transition-all duration-150 cursor-pointer border hover:border-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 ${
                                isSpokenNow
                                  ? "bg-[#FF5A5F]/15 dark:bg-[#FF5A5F]/25 border-[#FF5A5F] scale-105"
                                  : saved
                                  ? "bg-amber-100/80 dark:bg-amber-900/40 border-amber-400/70"
                                  : "border-transparent"
                              }`}
                            >
                              {showPinyin && (
                                <span
                                  className={`text-[10px] font-bold leading-tight ${
                                    isSpokenNow
                                      ? "text-[#FF5A5F]"
                                      : "text-stone-500 dark:text-stone-400 group-hover:text-[#FF5A5F]"
                                  }`}
                                >
                                  {tok.pinyin}
                                </span>
                              )}
                              <span
                                className={`text-lg sm:text-xl font-extrabold hanzi-font leading-tight border-b-2 ${
                                  isSpokenNow
                                    ? "text-[#FF5A5F] border-[#FF5A5F]"
                                    : `${
                                        hskStyle
                                          ? hskStyle.border
                                          : "border-transparent"
                                      } text-stone-900 dark:text-stone-100 group-hover:text-[#FF5A5F]`
                                }`}
                              >
                                {tok.text}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {showTranslation &&
                        cap.meaning_id &&
                        cap.meaning_id !== "-" && (
                          <p
                            className={`text-xs sm:text-sm font-semibold mt-2 ${
                              isCurrent
                                ? "text-stone-900 dark:text-stone-100"
                                : "text-stone-600 dark:text-stone-400"
                            }`}
                          >
                            {cap.meaning_id}
                          </p>
                        )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Caption Accuracy Reminder & Feedback Link */}
      <div className="mt-5 mb-0 lg:mb-6 rounded-2xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 flex items-start sm:items-center gap-2.5 text-xs text-stone-600 dark:text-stone-300">
        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">
          {isEn
            ? "Captions & translations are auto-generated and may contain mistakes. Spot an error? "
            : "Caption & terjemahan dibuat otomatis sehingga mungkin ada yang kurang tepat. Ada koreksi? "}
          <Link
            href={`/feedback?videoId=${encodeURIComponent(
              video.id
            )}&videoTitle=${encodeURIComponent(
              video.title
            )}&videoSlug=${encodeURIComponent(video.slug || video.id)}`}
            className="font-extrabold text-[#FF5A5F] hover:underline whitespace-nowrap"
          >
            {isEn ? "Send feedback here →" : "Kirim feedback di sini →"}
          </Link>
        </p>
      </div>

      {/* Mobile Sticky Bottom Music-Player Dock */}
      <div
        ref={mobileDockRef}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30"
      >
        {renderMusicPlayerDeck(true)}
      </div>

      {/* Word Detail Modal */}
      <WordDetailModal
        token={selectedWord?.token ?? null}
        caption={selectedWord?.caption ?? null}
        isBookmarked={
          selectedWord ? bookmarkedWords.has(selectedWord.token.text) : false
        }
        bookmarkLoading={bookmarkLoading}
        isLoggedIn={Boolean(user)}
        onClose={() => setSelectedWord(null)}
        onToggleBookmark={handleToggleWordBookmark}
      />
    </div>
  );
}
