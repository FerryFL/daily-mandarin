"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useId,
  useState,
} from "react";
import { Loader2, Maximize2, Play } from "lucide-react";
import { formatTime } from "@/lib/mandarin/processor";
import type { VideoSourceType } from "@/types/mandarin";

export interface HybridPlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number, autoPlay?: boolean) => void;
  setPlaybackRate: (rate: number) => void;
}

interface HybridVideoPlayerProps {
  sourceType: VideoSourceType;
  videoUrl: string;
  youtubeId?: string | null;
  onTimeUpdate: (currentTime: number) => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onDurationChange?: (durationSeconds: number) => void;
  /** Optional interceptor when user taps play on the custom overlay. Return true to handle play externally (e.g., replay section from start). */
  onPlayRequest?: () => boolean | void;
  initialTime?: number;
  initialPlaybackRate?: number;
  /**
   * When true, renders our custom player chrome overlay for self-hosted ("upload") videos.
   * Note: For YouTube embeds, native YouTube controls are always kept unobstructed
   * to comply with YouTube API Services ToS & Google Play policies.
   */
  customControls?: boolean;
  /** Optional clip bounds for custom scrubber display */
  clipStart?: number;
  clipEnd?: number | null;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        config: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onApiChange?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: {
              data: number;
              target: YTPlayerInstance;
            }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  unloadModule?: (moduleName: string) => void;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existingCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (existingCallback) existingCallback();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

export const HybridVideoPlayer = forwardRef<
  HybridPlayerHandle,
  HybridVideoPlayerProps
>(function HybridVideoPlayer(
  {
    sourceType,
    videoUrl,
    youtubeId,
    onTimeUpdate,
    onPlayStateChange,
    onDurationChange,
    onPlayRequest,
    initialTime = 0,
    initialPlaybackRate = 1,
    customControls = false,
    clipStart = 0,
    clipEnd = null,
  },
  ref
) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  const onPlayStateChangeRef = useRef(onPlayStateChange);
  const onDurationChangeRef = useRef(onDurationChange);
  const reactId = useId().replace(/:/g, "");
  const ytContainerId = `yt-player-${reactId}`;

  const [localPlaying, setLocalPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [localTime, setLocalTime] = useState(initialTime);
  const [localDuration, setLocalDuration] = useState(0);
  const pendingPlayRef = useRef(false);
  const pendingSeekRef = useRef<{ seconds: number; autoPlay: boolean } | null>(
    null
  );

  useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdate;
  }, [onTimeUpdate]);

  useEffect(() => {
    onPlayStateChangeRef.current = onPlayStateChange;
  }, [onPlayStateChange]);

  useEffect(() => {
    onDurationChangeRef.current = onDurationChange;
  }, [onDurationChange]);

  const doPlay = () => {
    if (sourceType === "upload") {
      setIsBuffering(true);
      htmlVideoRef.current?.play().catch(() => setIsBuffering(false));
    } else if (ytReadyRef.current && ytPlayerRef.current) {
      setIsBuffering(true);
      ytPlayerRef.current.playVideo();
    } else {
      // Queue play until YouTube player finishes onReady
      pendingPlayRef.current = true;
      setIsBuffering(true);
    }
  };

  const doPause = () => {
    pendingPlayRef.current = false;
    setIsBuffering(false);
    if (sourceType === "upload") {
      htmlVideoRef.current?.pause();
    } else if (ytReadyRef.current) {
      ytPlayerRef.current?.pauseVideo();
    }
  };

  const doSeek = (seconds: number, autoPlay = false) => {
    setLocalTime(seconds);
    if (sourceType === "upload" && htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = seconds;
      onTimeUpdateRef.current(seconds);
      if (autoPlay) {
        setIsBuffering(true);
        htmlVideoRef.current.play().catch(() => setIsBuffering(false));
      }
    } else if (ytReadyRef.current && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(seconds, true);
      onTimeUpdateRef.current(seconds);
      if (autoPlay) {
        setIsBuffering(true);
        ytPlayerRef.current.playVideo();
      }
    } else {
      pendingSeekRef.current = { seconds, autoPlay };
      if (autoPlay) {
        pendingPlayRef.current = true;
        setIsBuffering(true);
      }
    }
  };

  useImperativeHandle(ref, () => ({
    play: doPlay,
    pause: doPause,
    seekTo: doSeek,
    setPlaybackRate: (rate: number) => {
      if (sourceType === "upload" && htmlVideoRef.current) {
        htmlVideoRef.current.playbackRate = rate;
      } else if (ytReadyRef.current && ytPlayerRef.current) {
        ytPlayerRef.current.setPlaybackRate(rate);
      }
    },
  }));

  // Initialize YouTube IFrame Player
  useEffect(() => {
    if (sourceType !== "youtube" || !youtubeId) return;

    let cancelled = false;
    ytReadyRef.current = false;
    setIsBuffering(false);

    loadYouTubeIframeAPI().then(() => {
      if (cancelled || !window.YT?.Player) return;

      const player = new window.YT.Player(ytContainerId, {
        videoId: youtubeId,
        playerVars: {
          rel: 0,
          playsinline: 1,
          cc_load_policy: 0,
          iv_load_policy: 3,
          // Always keep native YouTube controls enabled & unobstructed (YouTube API ToS)
          controls: 1,
          disablekb: 0,
          fs: 1,
          start: initialTime > 0 ? Math.floor(initialTime) : 0,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            ytPlayerRef.current = event.target;
            ytReadyRef.current = true;
            // Force-disable YouTube's built-in CC overlay
            try {
              event.target.unloadModule?.("captions");
              event.target.unloadModule?.("cc");
            } catch {
              // ignore
            }
            const dur = event.target.getDuration?.();
            if (typeof dur === "number" && dur > 0) {
              setLocalDuration(dur);
              onDurationChangeRef.current?.(dur);
            }
            if (initialPlaybackRate !== 1) {
              event.target.setPlaybackRate(initialPlaybackRate);
            }
            if (pendingSeekRef.current) {
              const { seconds, autoPlay } = pendingSeekRef.current;
              pendingSeekRef.current = null;
              event.target.seekTo(seconds, true);
              setLocalTime(seconds);
              onTimeUpdateRef.current(seconds);
              if (autoPlay || pendingPlayRef.current) {
                pendingPlayRef.current = false;
                setIsBuffering(true);
                event.target.playVideo();
              }
            } else {
              if (initialTime > 0) {
                event.target.seekTo(initialTime, true);
                setLocalTime(initialTime);
                onTimeUpdateRef.current(initialTime);
              }
              if (pendingPlayRef.current) {
                pendingPlayRef.current = false;
                setIsBuffering(true);
                event.target.playVideo();
              }
            }
          },
          onApiChange: (event) => {
            if (cancelled) return;
            try {
              event.target.unloadModule?.("captions");
              event.target.unloadModule?.("cc");
            } catch {
              // ignore
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const playing =
              event.data === (window.YT?.PlayerState?.PLAYING ?? 1);
            const buffering =
              event.data === (window.YT?.PlayerState?.BUFFERING ?? 3);
            setLocalPlaying(playing);
            setIsBuffering(buffering);
            onPlayStateChangeRef.current?.(playing);

            if (playing) {
              try {
                event.target.unloadModule?.("captions");
                event.target.unloadModule?.("cc");
              } catch {
                // ignore
              }
              if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
              pollTimerRef.current = window.setInterval(() => {
                if (ytPlayerRef.current) {
                  const t = ytPlayerRef.current.getCurrentTime();
                  if (typeof t === "number" && !Number.isNaN(t)) {
                    setLocalTime(t);
                    onTimeUpdateRef.current(t);
                  }
                }
              }, 120);
            } else {
              if (pollTimerRef.current) {
                window.clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              if (ytPlayerRef.current) {
                const t = ytPlayerRef.current.getCurrentTime();
                if (typeof t === "number" && !Number.isNaN(t)) {
                  setLocalTime(t);
                  onTimeUpdateRef.current(t);
                }
              }
            }
          },
        },
      });

      ytPlayerRef.current = player;
    });

    return () => {
      cancelled = true;
      ytReadyRef.current = false;
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [
    sourceType,
    youtubeId,
    ytContainerId,
    initialTime,
    initialPlaybackRate,
  ]);

  // Pause YouTube playback when tab/app goes to background (YouTube ToS & Google Play compliance)
  useEffect(() => {
    if (sourceType !== "youtube") return;

    const pauseIfBackgrounded = () => {
      if (document.hidden) {
        pendingPlayRef.current = false;
        setIsBuffering(false);
        if (ytReadyRef.current && ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
      }
    };

    const handlePageHide = () => {
      pendingPlayRef.current = false;
      setIsBuffering(false);
      if (ytReadyRef.current && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
    };

    document.addEventListener("visibilitychange", pauseIfBackgrounded);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", pauseIfBackgrounded);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [sourceType]);

  // Apply initialTime & initialPlaybackRate for HTML5 video
  useEffect(() => {
    if (sourceType !== "upload" || !htmlVideoRef.current) return;
    const videoEl = htmlVideoRef.current;
    const handleLoaded = () => {
      if (initialPlaybackRate !== 1) {
        videoEl.playbackRate = initialPlaybackRate;
      }
      if (initialTime > 0) {
        videoEl.currentTime = initialTime;
        setLocalTime(initialTime);
        onTimeUpdateRef.current(initialTime);
      }
    };
    videoEl.addEventListener("loadedmetadata", handleLoaded);
    return () => videoEl.removeEventListener("loadedmetadata", handleLoaded);
  }, [sourceType, initialTime, initialPlaybackRate]);

  const effectiveEnd = clipEnd ?? (localDuration > 0 ? localDuration : 1);
  const effectiveSpan = Math.max(0.1, effectiveEnd - clipStart);
  const scrubPct = Math.min(
    100,
    Math.max(0, ((localTime - clipStart) / effectiveSpan) * 100)
  );

  const handleScrubClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetSec = clipStart + ratio * effectiveSpan;
    doSeek(targetSec, localPlaying);
  };

  const handleToggleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = wrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  // Only use custom overlay on self-hosted HTML5 uploads; never obscure YouTube IFrame
  const showUploadCustomOverlay = customControls && sourceType === "upload";

  return (
    <div
      ref={wrapperRef}
      className="relative w-full aspect-video bg-stone-950 rounded-2xl overflow-hidden shadow-lg group select-none"
    >
      {sourceType === "youtube" ? (
        youtubeId ? (
          <div id={ytContainerId} className="w-full h-full" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-400 text-sm">
            YouTube Video ID tidak valid.
          </div>
        )
      ) : (
        <video
          ref={htmlVideoRef}
          src={videoUrl}
          controls={!showUploadCustomOverlay}
          playsInline
          className="w-full h-full object-contain"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setLocalDuration(dur);
              onDurationChangeRef.current?.(dur);
            }
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setLocalTime(t);
            onTimeUpdateRef.current(t);
          }}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setLocalPlaying(true);
            onPlayStateChangeRef.current?.(true);
          }}
          onPlay={() => {
            setLocalPlaying(true);
            onPlayStateChangeRef.current?.(true);
          }}
          onPause={() => {
            setIsBuffering(false);
            setLocalPlaying(false);
            onPlayStateChangeRef.current?.(false);
          }}
          onEnded={() => {
            setIsBuffering(false);
            setLocalPlaying(false);
            onPlayStateChangeRef.current?.(false);
          }}
        />
      )}

      {/* Custom Player Chrome Overlay (HTML5 upload videos only — never over YouTube IFrame) */}
      {showUploadCustomOverlay && (
        <>
          {/* Clickable Video Surface to toggle Play/Pause */}
          <div
            onClick={() => {
              if (localPlaying) {
                doPause();
              } else {
                const handled = onPlayRequest?.();
                if (!handled) {
                  doPlay();
                }
              }
            }}
            className="absolute inset-0 z-10 cursor-pointer flex items-center justify-center"
          >
            {isBuffering ? (
              <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-2xl bg-black/65 backdrop-blur-xs text-white shadow-2xl">
                <Loader2 className="w-8 h-8 animate-spin text-[#FF5A5F]" />
                <span className="text-[11px] font-bold tracking-wide">
                  Memuat video...
                </span>
              </div>
            ) : !localPlaying ? (
              <div className="w-16 h-16 rounded-full bg-[#FF5A5F]/95 text-white flex items-center justify-center shadow-2xl border-4 border-white/80 transition-transform group-hover:scale-105">
                <Play className="w-7 h-7 fill-current ml-1" />
              </div>
            ) : null}
          </div>

          {/* Custom Bottom Progress Scrubber Overlay */}
          <div className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3.5 pt-6 pb-2.5 flex items-center gap-2.5">
            <span className="text-[11px] font-mono font-bold text-white/90 tabular-nums shrink-0">
              {formatTime(Math.max(0, localTime - clipStart))}
            </span>

            <div
              onClick={handleScrubClick}
              className="flex-1 h-4 flex items-center cursor-pointer group/bar"
            >
              <div className="w-full h-1.5 group-hover/bar:h-2 rounded-full bg-white/25 overflow-hidden transition-all relative">
                <div
                  className="h-full bg-[#FF5A5F] rounded-full transition-all duration-100"
                  style={{ width: `${scrubPct}%` }}
                />
              </div>
            </div>

            <span className="text-[11px] font-mono font-bold text-white/75 tabular-nums shrink-0">
              {formatTime(effectiveSpan)}
            </span>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title="Layar penuh"
              className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
});
