"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Play, Search, Film, Clock, PlusCircle, ArrowRight, Loader2, Clapperboard } from "lucide-react";
import { HskBadge } from "@/components/HskBadge";
import { usePreferences } from "@/components/PreferencesProvider";
import { formatTime } from "@/lib/mandarin/processor";
import {
  formatHskLevelLabel,
  type HskLevel,
  type MandarinVideo,
} from "@/types/mandarin";

interface VideoCatalogProps {
  videos: MandarinVideo[];
  onOpenRequest?: () => void;
}

export function VideoCatalog({ videos, onOpenRequest }: VideoCatalogProps) {
  const { hskVersion, hskLevels, lang, t } = usePreferences();
  const isEn = lang === "en";
  const [selectedHsk, setSelectedHsk] = useState<HskLevel | "all">("all");
  const [selectedSeries, setSelectedSeries] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openingVideoId, setOpeningVideoId] = useState<string | null>(null);

  useEffect(() => {
    if (hskVersion === "2.0" && selectedHsk === 7) {
      setSelectedHsk("all");
    }
  }, [hskVersion, selectedHsk]);

  const seriesOptions = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    let othersCount = 0;

    for (const v of videos) {
      const raw = v.series?.trim();
      if (
        !raw ||
        raw.toLowerCase() === "lainnya" ||
        raw.toLowerCase() === "others"
      ) {
        othersCount++;
        continue;
      }
      const key = raw.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count++;
      } else {
        map.set(key, { label: raw, count: 1 });
      }
    }

    const list = Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    if (othersCount > 0) {
      list.push({
        key: "__others__",
        label: isEn ? "Others" : "Lainnya",
        count: othersCount,
      });
    }

    return list;
  }, [videos, isEn]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (selectedHsk !== "all") {
        const minLvl = v.hsk_level;
        const maxLvl =
          v.hsk_level_max && v.hsk_level_max >= minLvl
            ? v.hsk_level_max
            : minLvl;
        if (selectedHsk < minLvl || selectedHsk > maxLvl) return false;
      }
      if (selectedSeries !== "all") {
        const vSeries = v.series?.trim().toLowerCase() ?? "";
        if (selectedSeries === "__others__") {
          if (vSeries && vSeries !== "lainnya" && vSeries !== "others") {
            return false;
          }
        } else if (vSeries !== selectedSeries) {
          return false;
        }
      }
      if (q) {
        const matchTitle = v.title.toLowerCase().includes(q);
        const matchDesc = (v.description ?? "").toLowerCase().includes(q);
        const matchCat = v.category.toLowerCase().includes(q);
        const matchSeries = (v.series || "Lainnya").toLowerCase().includes(q);
        return matchTitle || matchDesc || matchCat || matchSeries;
      }
      return true;
    });
  }, [videos, selectedHsk, selectedSeries, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Section Header + Clean Filter Toolbar */}
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100">
              {isEn ? "Video Library" : "Pustaka Video"}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              {isEn
                ? "Pick an HSK level or search for your favorite dramas & videos"
                : "Pilih level HSK atau cari judul drama & video favoritmu"}
            </p>
          </div>
          <span className="text-xs font-semibold text-stone-400 tabular-nums shrink-0">
            {isEn
              ? `${filteredVideos.length} of ${videos.length} videos`
              : `${filteredVideos.length} dari ${videos.length} video`}
          </span>
        </div>

        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200/90 dark:border-[#343B54] p-3 sm:p-3.5 space-y-3 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              <button
                type="button"
                onClick={() => setSelectedHsk("all")}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedHsk === "all"
                    ? "bg-[#FF5A5F] text-white shadow-xs"
                    : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-[#30364D]"
                }`}
              >
                {t.allLevels}
              </button>
              {hskLevels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedHsk(lvl)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    selectedHsk === lvl
                      ? "bg-[#FF5A5F] text-white shadow-xs"
                      : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-[#30364D]"
                  }`}
                >
                  {formatHskLevelLabel(lvl)}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-3.5 py-2 text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors"
              />
            </div>
          </div>

          {seriesOptions.length > 0 && (
            <div className="pt-2.5 border-t border-stone-100 dark:border-[#343B54] flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-stone-400 mr-1">
                <Clapperboard className="w-3.5 h-3.5" />
                {isEn ? "Series / Movies:" : "Serial / Film:"}
              </span>
              <button
                type="button"
                onClick={() => setSelectedSeries("all")}
                className={`shrink-0 px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedSeries === "all"
                    ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs"
                    : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-[#30364D]"
                }`}
              >
                {isEn ? "All" : "Semua"}
              </button>
              {seriesOptions.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() =>
                    setSelectedSeries((prev) => (prev === s.key ? "all" : s.key))
                  }
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    selectedSeries === s.key
                      ? "bg-[#FF5A5F] text-white shadow-xs"
                      : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200/80 dark:hover:bg-[#30364D]"
                  }`}
                >
                  <span>{s.label}</span>
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
                      selectedSeries === s.key
                        ? "bg-white/20 text-white"
                        : "bg-stone-200/80 dark:bg-[#262B3D] text-stone-500 dark:text-stone-400"
                    }`}
                  >
                    {s.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Video Grid */}
      {filteredVideos.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-stone-100 dark:bg-[#1D2130] text-stone-400 flex items-center justify-center mx-auto">
            <Film className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-stone-900 dark:text-stone-100">
            {t.emptyVideosTitle}
          </h3>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            {t.emptyVideosDesc}
          </p>
          {onOpenRequest && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenRequest}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {isEn ? "Request This Video" : "Request Video Ini ke Admin"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredVideos.map((video) => {
            const thumb =
              video.thumbnail_url ||
              (video.youtube_id
                ? `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`
                : null);

            const isOpening = openingVideoId === video.id;

            return (
              <Link
                key={video.id}
                href={`/watch/${video.slug || video.id}`}
                onClick={() => setOpeningVideoId(video.id)}
                className={`group bg-white dark:bg-[#262B3D] rounded-2xl border overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col ${
                  isOpening
                    ? "border-[#FF5A5F] ring-2 ring-[#FF5A5F]/30 scale-[0.99]"
                    : "border-stone-200/90 dark:border-[#343B54] hover:border-[#FF5A5F]/60"
                }`}
              >
                {/* 16:9 Thumbnail */}
                <div className="relative aspect-video bg-stone-900 overflow-hidden">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-stone-800 to-stone-900 text-stone-500">
                      <Film className="w-10 h-10" />
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <HskBadge
                      level={video.hsk_level}
                      maxLevel={video.hsk_level_max}
                      size="sm"
                    />
                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-black/60 text-white/95 backdrop-blur-xs">
                      {video.category}
                    </span>
                  </div>

                  {video.duration_seconds ? (
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold bg-black/75 text-white/95">
                      <Clock className="w-3 h-3 text-stone-300" />
                      {formatTime(video.duration_seconds)}
                    </span>
                  ) : null}

                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                      isOpening
                        ? "opacity-100 bg-black/45 backdrop-blur-[1px]"
                        : "opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    {isOpening ? (
                      <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 text-white text-xs font-bold shadow-lg">
                        <Loader2 className="w-4 h-4 animate-spin text-[#FF5A5F]" />
                        {isEn ? "Opening..." : "Membuka..."}
                      </span>
                    ) : (
                      <span className="w-12 h-12 rounded-full bg-[#FF5A5F] text-white flex items-center justify-center shadow-lg ring-4 ring-white/25">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Content */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    {video.series && (
                      <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#FF5A5F]">
                        <Clapperboard className="w-3 h-3 shrink-0" />
                        <span className="truncate">{video.series}</span>
                      </div>
                    )}
                    <h3 className="font-bold text-stone-900 dark:text-stone-100 group-hover:text-[#FF5A5F] transition-colors line-clamp-2 leading-snug text-[15px]">
                      {video.title}
                    </h3>
                    {video.description && (
                      <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400 line-clamp-2 leading-relaxed">
                        {video.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-stone-100 dark:border-[#343B54] flex items-center justify-between text-xs">
                    <span className="font-medium text-stone-400">
                      {video.source_type === "youtube" ? "YouTube" : "MP4"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#FF5A5F] group-hover:translate-x-0.5 transition-transform">
                      {t.startLearning}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Subtle Bottom Request Banner */}
      {onOpenRequest && filteredVideos.length > 0 && (
        <div className="rounded-2xl bg-stone-100/80 dark:bg-[#262B3D]/70 border border-stone-200 dark:border-[#343B54] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {isEn
                ? "Have a Chinese drama or YouTube video you want to learn from?"
                : "Ada drama China atau video YouTube yang pengen dipelajari?"}
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? "Send us the YouTube link and we'll help find the subtitles & generate interactive captions."
                : "Kirim link YouTube-nya, nanti admin bantu cariin subtitle & generate caption interaktifnya."}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRequest}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-800 dark:text-stone-100 hover:text-[#FF5A5F] text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-[#FF5A5F]" />
            Request Video
          </button>
        </div>
      )}
    </div>
  );
}
