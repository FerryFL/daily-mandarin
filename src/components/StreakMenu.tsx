"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Check,
  ChevronRight,
  Flame,
  Gamepad2,
  Gem,
  Layers,
  Play,
  ShoppingBag,
  Snowflake,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useGamification } from "@/components/GamificationProvider";
import { usePreferences } from "@/components/PreferencesProvider";

const DAY_LABEL_EN: Record<string, string> = {
  Min: "Sun",
  Sen: "Mon",
  Sel: "Tue",
  Rab: "Wed",
  Kam: "Thu",
  Jum: "Fri",
  Sab: "Sat",
};

export function StreakMenu({
  fullWidth = false,
  hideGems = false,
}: {
  fullWidth?: boolean;
  hideGems?: boolean;
} = {}) {
  const { user, loading: authLoading } = useAuth();
  const { data, loading } = useGamification();
  const { lang } = usePreferences();
  const isEn = lang === "en";
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Only render for logged-in users
  if (authLoading || !user) return null;

  if (!data && loading) {
    return (
      <div
        className={`h-10 rounded-2xl bg-stone-200 dark:bg-[#262B3D] animate-pulse ${
          fullWidth ? "w-full" : hideGems ? "w-16" : "w-36 rounded-full"
        }`}
      />
    );
  }

  if (!data) return null;

  const isActiveToday = data.status === "active_today";
  const isFrozen = data.status === "frozen";

  const quickMissions = [
    {
      key: "fill_blank" as const,
      label: isEn ? "Sentence Practice" : "Latihan Kalimat",
      desc: isEn ? "Complete 1 level" : "Selesaikan 1 level",
      href: "/practice",
      icon: Gamepad2,
      gems: 15,
      done: data.today_activities.includes("fill_blank"),
    },
    {
      key: "flashcard" as const,
      label: isEn ? "Flashcards" : "Flashcard",
      desc: isEn ? "Review at least 5 cards" : "Review minimal 5 kartu",
      href: "/flashcards",
      icon: Layers,
      gems: 10,
      done: data.today_activities.includes("flashcard"),
    },
    {
      key: "video" as const,
      label: isEn ? "Watch Video" : "Tonton Video",
      desc: isEn ? "Watch 45s / 1 section" : "Nonton 45 dtk / 1 bagian",
      href: "/",
      icon: Play,
      gems: 10,
      done: data.today_activities.includes("video"),
    },
  ];

  return (
    <div ref={containerRef} className={`relative ${fullWidth ? "w-full" : ""}`}>
      {/* Larger, Prominent Badges: Streak + Gems */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={isEn ? "Streak & Gems Details" : "Detail Streak dan Gems"}
        className={`items-center gap-1.5 sm:gap-2 cursor-pointer ${
          fullWidth ? "grid grid-cols-2 w-full" : "inline-flex"
        }`}
      >
        {/* Streak Pill */}
        <span
          title={
            isFrozen
              ? isEn
                ? "Streak Protected by Freeze"
                : "Streak Dilindungi Freeze"
              : isEn
              ? "Daily Streak"
              : "Streak Harian"
          }
          className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl text-xs sm:text-[15px] font-extrabold ${
            isActiveToday
              ? "bg-[#FF5A5F] text-white border-2 border-[#FF5A5F] shadow-xs"
              : isFrozen
              ? "bg-white dark:bg-[#262B3D] text-sky-600 dark:text-sky-300 border-2 border-sky-300 dark:border-sky-600 shadow-sm shadow-sky-500/15"
              : "bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 border-2 border-stone-200 dark:border-[#343B54]"
          }`}
        >
          <Flame
            className={`w-3.5 h-3.5 sm:w-5 sm:h-5 ${
              isActiveToday
                ? "text-white fill-white/90"
                : isFrozen
                ? "text-sky-500 fill-sky-400"
                : "text-[#FF5A5F]/80"
            }`}
          />
          <span className="tabular-nums leading-none">{data.current_streak}</span>
        </span>

        {/* Gems Pill */}
        {!hideGems && (
          <span
            title={isEn ? "Gems Balance" : "Saldo Gems"}
            className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl text-xs sm:text-[15px] font-extrabold bg-sky-50 dark:bg-sky-950/45 text-sky-700 dark:text-sky-300 border-2 border-sky-200/90 dark:border-sky-800/70"
          >
            <Gem className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-sky-500 dark:text-sky-400 fill-sky-400/30" />
            <span className="tabular-nums leading-none">{data.gems}</span>
          </span>
        )}
      </button>

      {/* Clean, Informative Popover */}
      {open && (
        <div
          className={`absolute w-[300px] sm:w-[320px] rounded-3xl bg-white dark:bg-[#23283A] border border-stone-200/90 dark:border-[#343B54] shadow-2xl p-4 z-50 space-y-4 ${
            fullWidth ? "right-full top-0 mr-5" : "right-0 mt-2.5"
          }`}
        >
          {/* Centered Hero Streak Header with subtle symmetrical accents */}
          <div className="flex items-center justify-center gap-3.5 py-1">
            <div
              aria-hidden="true"
              className="flex-1 flex items-center justify-end gap-1.5"
            >
              <span
                className={`h-[2px] flex-1 rounded-full ${
                  isActiveToday
                    ? "bg-gradient-to-r from-transparent to-[#FF5A5F]/45"
                    : isFrozen
                    ? "bg-gradient-to-r from-transparent to-sky-400/55"
                    : "bg-gradient-to-r from-transparent to-stone-300/60 dark:to-stone-600/50"
                }`}
              />
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isActiveToday
                    ? "bg-[#FF5A5F]/70"
                    : isFrozen
                    ? "bg-sky-400/80"
                    : "bg-stone-300 dark:bg-stone-600"
                }`}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Flame
                className={`w-5 h-5 ${
                  isActiveToday
                    ? "text-[#FF5A5F] fill-[#FF5A5F]/85"
                    : isFrozen
                    ? "text-sky-500 fill-sky-400"
                    : "text-[#FF5A5F]/70 fill-[#FF5A5F]/25"
                }`}
              />
              <span
                className={`text-2xl font-extrabold tabular-nums leading-none ${
                  isFrozen
                    ? "text-sky-600 dark:text-sky-300"
                    : "text-stone-900 dark:text-stone-100"
                }`}
              >
                {data.current_streak}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="flex-1 flex items-center justify-start gap-1.5"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isActiveToday
                    ? "bg-[#FF5A5F]/70"
                    : isFrozen
                    ? "bg-cyan-400/80"
                    : "bg-stone-300 dark:bg-stone-600"
                }`}
              />
              <span
                className={`h-[2px] flex-1 rounded-full ${
                  isActiveToday
                    ? "bg-gradient-to-l from-transparent to-[#FF5A5F]/45"
                    : isFrozen
                    ? "bg-gradient-to-l from-transparent to-cyan-400/55"
                    : "bg-gradient-to-l from-transparent to-stone-300/60 dark:to-stone-600/50"
                }`}
              />
            </div>
          </div>

          {/* 7-Day Minimal Dots */}
          <div className="grid grid-cols-7 gap-1 bg-stone-50 dark:bg-[#1B1F2E] rounded-2xl p-2.5">
            {data.recent_days.map((day) => {
              const isToday = day.date === data.today;
              return (
                <div
                  key={day.date}
                  title={day.date}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                      day.state === "active"
                        ? "bg-[#FF5A5F] text-white shadow-xs"
                        : day.state === "freeze"
                        ? "bg-gradient-to-br from-sky-400 to-blue-500 text-white shadow-xs"
                        : day.state === "today_pending"
                        ? "border-2 border-dashed border-amber-400 dark:border-amber-500 text-amber-400"
                        : "bg-stone-200/80 dark:bg-[#2A3045] text-transparent"
                    }`}
                  >
                    {day.state === "active" || day.state === "freeze" ? (
                      <Flame className="w-3.5 h-3.5 fill-white" />
                    ) : null}
                  </div>
                  <span
                    className={`text-[10px] font-bold leading-none ${
                      isToday
                        ? "text-[#FF5A5F]"
                        : "text-stone-400 dark:text-stone-500"
                    }`}
                  >
                    {isEn ? (DAY_LABEL_EN[day.label] ?? day.label) : day.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Informative Clickable Daily Missions */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                {isEn ? "Today's Missions" : "Misi Hari Ini"}
              </span>
              <span className="text-[10px] font-semibold text-stone-400 dark:text-stone-500">
                {isEn ? "Pick 1 for Streak 🔥" : "Pilih 1 untuk Streak 🔥"}
              </span>
            </div>

            <div className="space-y-1.5">
              {quickMissions.map((m) => {
                const Icon = m.icon;
                return (
                  <Link
                    key={m.key}
                    href={m.href}
                    onClick={() => setOpen(false)}
                    className={`group/item flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-2xl transition-colors ${
                      m.done
                        ? "bg-emerald-50/80 dark:bg-emerald-950/30"
                        : "bg-stone-50 dark:bg-[#1B1F2E] hover:bg-rose-50/70 dark:hover:bg-rose-950/25"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                          m.done
                            ? "bg-emerald-500 text-white"
                            : "bg-white dark:bg-[#262B3D] text-[#FF5A5F] shadow-2xs"
                        }`}
                      >
                        {m.done ? (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        ) : (
                          <Icon className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-extrabold leading-tight truncate ${
                            m.done
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-stone-800 dark:text-stone-100 group-hover/item:text-[#FF5A5F]"
                          }`}
                        >
                          {m.label}
                        </p>
                        <p className="text-[10px] font-semibold text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {m.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[11px] font-extrabold tabular-nums ${
                          m.done
                            ? "text-emerald-600/80 dark:text-emerald-400/80 line-through"
                            : "text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        +{m.gems} 💎
                      </span>
                      {!m.done && (
                        <ChevronRight className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 group-hover/item:text-[#FF5A5F] transition-colors" />
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Streak Freeze Status + Link to Dedicated Shop Page */}
          <Link
            href="/shop"
            onClick={() => setOpen(false)}
            className="w-full py-2.5 px-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100/90 dark:hover:bg-sky-950/65 border border-sky-200 dark:border-sky-800/70 text-sky-700 dark:text-sky-300 text-xs font-extrabold flex items-center justify-between gap-2 transition-colors"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Snowflake className="w-4 h-4 text-cyan-500 shrink-0" />
              <span className="truncate">
                Streak Freeze:{" "}
                <strong className="tabular-nums">
                  {data.streak_freezes}/{data.max_freezes}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] shrink-0">
              <ShoppingBag className="w-3.5 h-3.5 text-sky-500" />
              <span>{isEn ? "Shop" : "Toko"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
