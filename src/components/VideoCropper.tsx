"use client";

import React, { useRef, useState, useCallback, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";
import {
  HybridVideoPlayer,
  type HybridPlayerHandle,
} from "@/components/HybridVideoPlayer";
import { formatTime } from "@/lib/mandarin/processor";
import type { VideoSourceType } from "@/types/mandarin";

export const MAX_CLIP_DURATION_SECONDS = 1200; // 20 minutes

type DragMode = "start" | "end" | "window" | "scrub" | null;

interface VideoCropperProps {
  sourceType: VideoSourceType;
  videoUrl: string;
  youtubeId: string | null;
  clipStart: number;
  clipEnd: number | null;
  totalDuration: number | null;
  onTotalDurationDetected: (seconds: number) => void;
  onChangeCrop: (start: number, end: number | null) => void;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")}`;
}

export function VideoCropper({
  sourceType,
  videoUrl,
  youtubeId,
  clipStart,
  clipEnd,
  totalDuration,
  onTotalDurationDetected,
  onChangeCrop,
}: VideoCropperProps) {
  const playerRef = useRef<HybridPlayerHandle | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<DragMode>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    origStart: number;
    origEnd: number;
  }>({ clientX: 0, origStart: 0, origEnd: 0 });

  const [currentTime, setCurrentTime] = useState(clipStart);
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewingClip, setPreviewingClip] = useState(false);
  const [activeDrag, setActiveDrag] = useState<DragMode>(null);

  const effectiveTotal = Math.max(
    totalDuration ?? 0,
    clipEnd ?? 0,
    clipStart + 60,
    60
  );

  const resolvedEnd =
    clipEnd !== null
      ? clipEnd
      : totalDuration
      ? Math.min(totalDuration, clipStart + MAX_CLIP_DURATION_SECONDS)
      : Math.min(effectiveTotal, MAX_CLIP_DURATION_SECONDS);

  const clipLength = Math.max(0, resolvedEnd - clipStart);
  const exceedsLimit = clipLength > MAX_CLIP_DURATION_SECONDS;
  const sourceExceedsLimit =
    totalDuration !== null && totalDuration > MAX_CLIP_DURATION_SECONDS;

  // Auto-clamp initial crop window when a >15m video is loaded and clipEnd isn't set
  useEffect(() => {
    if (
      totalDuration !== null &&
      totalDuration > MAX_CLIP_DURATION_SECONDS &&
      clipEnd === null
    ) {
      onChangeCrop(0, MAX_CLIP_DURATION_SECONDS);
    }
  }, [totalDuration, clipEnd, onChangeCrop]);

  const handleTimeUpdate = useCallback(
    (time: number) => {
      setCurrentTime(time);
      if (previewingClip && time >= resolvedEnd - 0.15) {
        playerRef.current?.pause();
        setPreviewingClip(false);
      }
    },
    [previewingClip, resolvedEnd]
  );

  const applyStart = useCallback(
    (nextStart: number) => {
      const safeStart = Math.max(0, Math.min(nextStart, effectiveTotal - 1));
      let nextEnd = resolvedEnd;
      if (nextEnd <= safeStart + 1) {
        nextEnd = Math.min(effectiveTotal, safeStart + 5);
      }
      if (nextEnd - safeStart > MAX_CLIP_DURATION_SECONDS) {
        nextEnd = Math.min(effectiveTotal, safeStart + MAX_CLIP_DURATION_SECONDS);
      }
      onChangeCrop(Number(safeStart.toFixed(1)), Number(nextEnd.toFixed(1)));
    },
    [effectiveTotal, resolvedEnd, onChangeCrop]
  );

  const applyEnd = useCallback(
    (nextEnd: number) => {
      const safeEnd = Math.max(clipStart + 1, Math.min(nextEnd, effectiveTotal));
      let nextStart = clipStart;
      if (safeEnd - nextStart > MAX_CLIP_DURATION_SECONDS) {
        nextStart = Math.max(0, safeEnd - MAX_CLIP_DURATION_SECONDS);
      }
      onChangeCrop(Number(nextStart.toFixed(1)), Number(safeEnd.toFixed(1)));
    },
    [clipStart, effectiveTotal, onChangeCrop]
  );

  const clientXToSeconds = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return ratio * effectiveTotal;
    },
    [effectiveTotal]
  );

  // Pointer drag handlers for Start handle, End handle, Middle window slip, and Ruler scrub
  const beginDrag = (
    e: React.PointerEvent,
    mode: Exclude<DragMode, null>
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragModeRef.current = mode;
    setActiveDrag(mode);
    dragOriginRef.current = {
      clientX: e.clientX,
      origStart: clipStart,
      origEnd: resolvedEnd,
    };

    if (mode === "scrub") {
      const targetSec = clientXToSeconds(e.clientX);
      setCurrentTime(targetSec);
      playerRef.current?.seekTo(targetSec, false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const mode = dragModeRef.current;
    if (!mode) return;

    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    if (mode === "scrub") {
      const sec = clientXToSeconds(e.clientX);
      setCurrentTime(sec);
      playerRef.current?.seekTo(sec, false);
      return;
    }

    if (mode === "start") {
      const sec = clientXToSeconds(e.clientX);
      const clampedStart = Math.max(
        0,
        Math.min(sec, resolvedEnd - 1)
      );
      let nextEnd = resolvedEnd;
      if (nextEnd - clampedStart > MAX_CLIP_DURATION_SECONDS) {
        nextEnd = Math.min(effectiveTotal, clampedStart + MAX_CLIP_DURATION_SECONDS);
      }
      onChangeCrop(Math.round(clampedStart), Math.round(nextEnd));
      return;
    }

    if (mode === "end") {
      const sec = clientXToSeconds(e.clientX);
      const clampedEnd = Math.max(
        clipStart + 1,
        Math.min(sec, effectiveTotal)
      );
      let nextStart = clipStart;
      if (clampedEnd - nextStart > MAX_CLIP_DURATION_SECONDS) {
        nextStart = Math.max(0, clampedEnd - MAX_CLIP_DURATION_SECONDS);
      }
      onChangeCrop(Math.round(nextStart), Math.round(clampedEnd));
      return;
    }

    if (mode === "window") {
      const deltaPx = e.clientX - dragOriginRef.current.clientX;
      const deltaSec = (deltaPx / rect.width) * effectiveTotal;
      const span = dragOriginRef.current.origEnd - dragOriginRef.current.origStart;
      let nextStart = dragOriginRef.current.origStart + deltaSec;
      nextStart = Math.max(0, Math.min(nextStart, effectiveTotal - span));
      const nextEnd = nextStart + span;
      onChangeCrop(Math.round(nextStart), Math.round(nextEnd));
    }
  };

  const endDrag = () => {
    if (!dragModeRef.current) return;
    const finishedMode = dragModeRef.current;
    dragModeRef.current = null;
    setActiveDrag(null);
    if (finishedMode === "start") {
      playerRef.current?.seekTo(clipStart, false);
    } else if (finishedMode === "end") {
      playerRef.current?.seekTo(Math.max(clipStart, resolvedEnd - 2), false);
    }
  };

  // Generate clean time ruler ticks
  const rulerTicks = useMemo(() => {
    const tickCount = 6;
    const ticks: Array<{ sec: number; pct: number }> = [];
    for (let i = 0; i <= tickCount; i++) {
      const pct = (i / tickCount) * 100;
      const sec = Math.round((i / tickCount) * effectiveTotal);
      ticks.push({ sec, pct });
    }
    return ticks;
  }, [effectiveTotal]);

  const startPct = Math.min(100, (clipStart / effectiveTotal) * 100);
  const endPct = Math.min(100, (resolvedEnd / effectiveTotal) * 100);
  const widthPct = Math.max(1.5, endPct - startPct);
  const playheadPct = Math.min(100, Math.max(0, (currentTime / effectiveTotal) * 100));

  const hasValidSource =
    (sourceType === "youtube" && Boolean(youtubeId)) ||
    (sourceType === "upload" && Boolean(videoUrl.trim()));

  if (!hasValidSource) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-stone-300 dark:border-[#3A415A] p-8 text-center text-xs text-stone-500 dark:text-stone-400">
        Masukkan link YouTube atau upload MP4 di atas untuk membuka{" "}
        <strong>Video Trimmer Studio (maks. 20 menit)</strong>.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Warning when original video > 20 minutes */}
      {sourceExceedsLimit && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border-2 border-[#FF5A5F] flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
          <AlertTriangle className="w-4 h-4 text-[#FF5A5F] shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">
              Video asli berdurasi {formatTimecode(totalDuration)} (melebihi batas 20:00)!
            </p>
            <p className="mt-0.5 opacity-90">
              Geser handle kiri/kanan pada timeline di bawah untuk memotong durasi maksimal{" "}
              <strong>20 menit (20:00)</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Studio Editor Frame */}
      <div className="rounded-3xl bg-[#161925] border-2 border-[#343B54] overflow-hidden shadow-lg text-stone-100">
        {/* Top Studio Monitor Bar */}
        <div className="px-4 py-2.5 bg-[#1D2130] border-b border-[#343B54] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[#FF5A5F]" />
            <span className="text-xs font-extrabold tracking-wide uppercase text-stone-200">
              Video Trimmer
            </span>
            <span className="text-[11px] font-mono text-stone-400">
              {formatTimecode(currentTime)} / {formatTimecode(effectiveTotal)}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
              exceedsLimit
                ? "bg-[#FF5A5F] text-white"
                : "bg-[#262B3D] border border-[#3A415A] text-stone-100"
            }`}
          >
            {exceedsLimit ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                {formatTimecode(clipLength)} / 20:00 MAX
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                Durasi Clip: {formatTimecode(clipLength)} / 20:00
              </>
            )}
          </span>
        </div>

        {/* Video Monitor Preview */}
        <div className="p-4 pb-3 bg-[#121520]">
          <div className="max-w-xl mx-auto">
            <HybridVideoPlayer
              ref={playerRef}
              sourceType={sourceType}
              videoUrl={videoUrl}
              youtubeId={youtubeId}
              onTimeUpdate={handleTimeUpdate}
              onPlayStateChange={setIsPlaying}
              onDurationChange={(dur) => {
                onTotalDurationDetected(Math.round(dur));
              }}
              initialTime={clipStart}
            />
          </div>
        </div>

        {/* Transport Controls Deck */}
        <div className="px-4 py-2.5 bg-[#1D2130] border-y border-[#343B54] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                playerRef.current?.seekTo(Math.max(0, currentTime - 5), false)
              }
              title="Mundur 5 detik"
              className="p-2 rounded-xl bg-[#262B3D] hover:bg-[#323850] text-stone-200 cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() =>
                isPlaying
                  ? playerRef.current?.pause()
                  : playerRef.current?.play()
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" /> Putar
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                playerRef.current?.seekTo(
                  Math.min(effectiveTotal, currentTime + 5),
                  false
                )
              }
              title="Maju 5 detik"
              className="p-2 rounded-xl bg-[#262B3D] hover:bg-[#323850] text-stone-200 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>

            {previewingClip ? (
              <button
                type="button"
                onClick={() => {
                  setPreviewingClip(false);
                  playerRef.current?.pause();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-700 text-white text-xs font-extrabold cursor-pointer ml-1"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop Preview
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPreviewingClip(true);
                  playerRef.current?.seekTo(clipStart, true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#262B3D] border border-[#3A415A] hover:border-[#FF5A5F] text-stone-100 text-xs font-extrabold cursor-pointer ml-1"
              >
                <Play className="w-3 h-3 fill-current text-[#FF5A5F]" />
                Preview Potongan
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyStart(currentTime)}
              className="px-2.5 py-1.5 rounded-xl bg-[#262B3D] border border-[#3A415A] hover:border-[#FF5A5F] text-[11px] font-extrabold text-stone-200 cursor-pointer"
              title="Set titik mulai (In) dari posisi playhead"
            >
              [ Set In ({formatTime(currentTime)})
            </button>
            <button
              type="button"
              onClick={() => applyEnd(currentTime)}
              className="px-2.5 py-1.5 rounded-xl bg-[#262B3D] border border-[#3A415A] hover:border-[#FF5A5F] text-[11px] font-extrabold text-stone-200 cursor-pointer"
              title="Set titik selesai (Out) dari posisi playhead"
            >
              Set Out ({formatTime(currentTime)}) ]
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeCrop(
                  0,
                  Math.min(effectiveTotal, MAX_CLIP_DURATION_SECONDS)
                )
              }
              title="Reset crop"
              className="p-1.5 rounded-xl bg-[#262B3D] hover:bg-[#323850] text-stone-400 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* NLE Timeline Trimmer Deck */}
        <div
          className="p-4 pt-3 space-y-2 select-none"
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* Time Ruler (click/drag to scrub) */}
          <div
            onPointerDown={(e) => beginDrag(e, "scrub")}
            className="relative h-6 cursor-ew-resize flex items-end"
          >
            {rulerTicks.map((tk, i) => (
              <div
                key={i}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2 pointer-events-none"
                style={{
                  left: `${tk.pct}%`,
                  transform:
                    i === 0
                      ? "translateX(0%)"
                      : i === rulerTicks.length - 1
                      ? "translateX(-100%)"
                      : "translateX(-50%)",
                }}
              >
                <span className="text-[10px] font-mono text-stone-400 mb-0.5">
                  {formatTimecode(tk.sec)}
                </span>
                <span className="w-px h-2 bg-stone-500/70" />
              </div>
            ))}
          </div>

          {/* Filmstrip Track + Trim Selection Box */}
          <div
            ref={trackRef}
            onPointerDown={(e) => beginDrag(e, "scrub")}
            className="relative h-16 rounded-xl bg-[#262B3D] border border-[#3A415A] overflow-hidden cursor-ew-resize touch-none"
          >
            {/* Subtle Filmstrip Frame Cells */}
            <div className="absolute inset-0 grid grid-cols-12 divide-x divide-[#343B54]/60 pointer-events-none">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="h-full bg-gradient-to-b from-white/[0.03] to-transparent flex items-center justify-center"
                >
                  <div className="w-1 h-4 rounded-full bg-white/[0.06]" />
                </div>
              ))}
            </div>

            {/* Dimmed Excluded Left Region */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-black/65 pointer-events-none"
              style={{ width: `${startPct}%` }}
            />

            {/* Dimmed Excluded Right Region */}
            <div
              className="absolute top-0 bottom-0 right-0 bg-black/65 pointer-events-none"
              style={{ width: `${Math.max(0, 100 - endPct)}%` }}
            />

            {/* Draggable Selected Clip Window */}
            <div
              onPointerDown={(e) => beginDrag(e, "window")}
              className={`absolute top-0 bottom-0 border-y-[3px] border-[#FF5A5F] bg-[#FF5A5F]/15 cursor-grab active:cursor-grabbing flex items-center justify-center ${
                activeDrag === "window" ? "bg-[#FF5A5F]/25" : ""
              }`}
              style={{
                left: `${startPct}%`,
                width: `${widthPct}%`,
              }}
            >
              <span className="px-2 py-0.5 rounded-md bg-black/65 text-[11px] font-mono font-bold text-white pointer-events-none truncate">
                {formatTimecode(clipStart)} – {formatTimecode(resolvedEnd)}
              </span>

              {/* Left Trim Handle (In Point) */}
              <div
                onPointerDown={(e) => beginDrag(e, "start")}
                title="Geser untuk atur waktu mulai"
                className="absolute top-0 bottom-0 -left-2 w-4 bg-[#FF5A5F] hover:bg-rose-400 rounded-l-lg cursor-ew-resize flex items-center justify-center shadow-md touch-none"
              >
                <div className="flex gap-0.5 pointer-events-none">
                  <span className="w-0.5 h-5 rounded-full bg-white/90" />
                  <span className="w-0.5 h-5 rounded-full bg-white/90" />
                </div>
              </div>

              {/* Right Trim Handle (Out Point) */}
              <div
                onPointerDown={(e) => beginDrag(e, "end")}
                title="Geser untuk atur waktu selesai"
                className="absolute top-0 bottom-0 -right-2 w-4 bg-[#FF5A5F] hover:bg-rose-400 rounded-r-lg cursor-ew-resize flex items-center justify-center shadow-md touch-none"
              >
                <div className="flex gap-0.5 pointer-events-none">
                  <span className="w-0.5 h-5 rounded-full bg-white/90" />
                  <span className="w-0.5 h-5 rounded-full bg-white/90" />
                </div>
              </div>
            </div>

            {/* Live Playhead Needle */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none z-20"
              style={{ left: `${playheadPct}%` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 rotate-45 bg-white rounded-[2px]" />
            </div>
          </div>

          {/* Precision Numeric Footer */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-1.5 font-bold text-stone-300">
                <span className="text-[11px] uppercase text-stone-400">In</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={clipStart}
                  onChange={(e) => applyStart(Number(e.target.value))}
                  className="w-20 px-2.5 py-1 text-xs font-mono rounded-lg border border-[#3A415A] bg-[#1D2130] text-white focus:outline-none focus:border-[#FF5A5F]"
                />
                <span className="text-[11px] font-mono text-stone-400">
                  ({formatTimecode(clipStart)})
                </span>
              </label>

              <label className="flex items-center gap-1.5 font-bold text-stone-300">
                <span className="text-[11px] uppercase text-stone-400">Out</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={resolvedEnd}
                  onChange={(e) => applyEnd(Number(e.target.value))}
                  className="w-20 px-2.5 py-1 text-xs font-mono rounded-lg border border-[#3A415A] bg-[#1D2130] text-white focus:outline-none focus:border-[#FF5A5F]"
                />
                <span className="text-[11px] font-mono text-stone-400">
                  ({formatTimecode(resolvedEnd)})
                </span>
              </label>
            </div>

            <span className="text-[11px] text-stone-400">
              Tip: Geser handle merah kiri/kanan, atau tarik kotak tengah untuk menggeser jendela clip.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
