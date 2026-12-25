"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Crown,
  Flame,
  Gem,
  Globe,
  Loader2,
  LogIn,
  RefreshCw,
  Trophy,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import type {
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardScope,
} from "@/app/api/leaderboard/route";

interface LeaderboardResponse {
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  weekStart: string;
  weekEnd: string;
  today: string;
  timezone: string;
  requiresAuth: boolean;
  totalParticipants: number;
  followingCount: number;
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
}

function formatShortDate(ymd: string, isEn: boolean): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(isEn ? "en-US" : "id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

function UserAvatar({
  src,
  name,
  sizeClass = "w-10 h-10",
  ringClass = "",
}: {
  src: string | null;
  name: string;
  sizeClass?: string;
  ringClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-stone-200 dark:bg-[#1D2130] flex items-center justify-center shrink-0 ${ringClass}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <User className="w-1/2 h-1/2 text-stone-500 dark:text-stone-400" />
      )}
    </div>
  );
}

export default function LeaderboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { lang } = usePreferences();
  const toast = useToast();
  const isEn = lang === "en";

  const [metric, setMetric] = useState<LeaderboardMetric>("gems");
  const [period, setPeriod] = useState<LeaderboardPeriod>("weekly");
  const [scope, setScope] = useState<LeaderboardScope>("global");

  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        metric,
        period,
        scope,
        limit: "50",
      });
      const res = await fetch(`/api/leaderboard?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(
          isEn ? "Failed to load leaderboard" : "Gagal memuat papan peringkat"
        );
      }
      const json: LeaderboardResponse = await res.json();
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? "Failed to load leaderboard"
          : "Gagal memuat papan peringkat"
      );
    } finally {
      setLoading(false);
    }
  }, [metric, period, scope, isEn]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard, user?.id]);

  const handleToggleFollow = async (
    e: React.MouseEvent,
    target: LeaderboardEntry
  ) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast.info(
        isEn ? "Sign in first to follow learners!" : "Masuk dulu untuk mengikuti pelajar lain!"
      );
      return;
    }
    if (togglingIds[target.id]) return;

    setTogglingIds((prev) => ({ ...prev, [target.id]: true }));
    try {
      const res = await fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: target.id }),
      });
      if (!res.ok) {
        throw new Error("Failed");
      }
      const json: { following: boolean } = await res.json();
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === target.id
              ? { ...entry, is_following: json.following }
              : entry
          ),
        };
      });
      toast.success(
        json.following
          ? isEn
            ? `Following ${target.name}`
            : `Mengikuti ${target.name}`
          : isEn
          ? `Unfollowed ${target.name}`
          : `Berhenti mengikuti ${target.name}`
      );
    } catch {
      toast.error(
        isEn ? "Failed to update follow status" : "Gagal memperbarui status ikuti"
      );
    } finally {
      setTogglingIds((prev) => ({ ...prev, [target.id]: false }));
    }
  };

  const entries = data?.entries ?? [];
  const showPodium = entries.length >= 3;
  const podiumEntries = showPodium ? entries.slice(0, 3) : [];
  const listEntries = showPodium ? entries.slice(3) : entries;

  const isCurrentUserOutsideList = Boolean(
    data?.currentUser &&
      !entries.some((entry) => entry.id === data.currentUser?.id)
  );

  const renderScoreValue = (entry: LeaderboardEntry, compact = false) => {
    if (metric === "streak") {
      return (
        <span
          className={`inline-flex items-center gap-1 font-extrabold tabular-nums text-orange-600 dark:text-orange-400 ${
            compact ? "text-xs" : "text-sm sm:text-base"
          }`}
        >
          <Flame className="w-4 h-4 fill-orange-400/35 shrink-0" />
          <span>{entry.score}</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1 font-extrabold tabular-nums text-sky-600 dark:text-sky-400 ${
          compact ? "text-xs" : "text-sm sm:text-base"
        }`}
      >
        <Gem className="w-4 h-4 fill-sky-400/30 shrink-0" />
        <span>{entry.score.toLocaleString()}</span>
      </span>
    );
  };

  const renderRankRow = (entry: LeaderboardEntry) => {
    const isTop1 = entry.rank === 1;
    const isTop2 = entry.rank === 2;
    const isTop3 = entry.rank === 3;

    return (
      <div
        key={entry.id}
        className={`group flex items-center gap-3 sm:gap-4 px-3.5 sm:px-5 py-3 rounded-2xl border-2 transition-all ${
          entry.is_me
            ? "bg-rose-50/85 dark:bg-rose-950/35 border-[#FF5A5F] shadow-xs"
            : "bg-white dark:bg-[#262B3D] border-stone-200/90 dark:border-[#343B54] hover:border-stone-300 dark:hover:border-[#475070]"
        }`}
      >
        {/* Rank Number */}
        <div className="w-8 sm:w-9 flex items-center justify-center shrink-0">
          {isTop1 ? (
            <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 font-extrabold text-sm flex items-center justify-center">
              <Crown className="w-4 h-4 fill-amber-400" />
            </span>
          ) : isTop2 ? (
            <span className="w-8 h-8 rounded-xl bg-stone-200/90 dark:bg-stone-700/70 text-stone-700 dark:text-stone-200 font-extrabold text-sm flex items-center justify-center">
              2
            </span>
          ) : isTop3 ? (
            <span className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-extrabold text-sm flex items-center justify-center">
              3
            </span>
          ) : (
            <span
              className={`text-sm font-extrabold tabular-nums ${
                entry.is_me
                  ? "text-[#FF5A5F]"
                  : "text-stone-400 dark:text-stone-500"
              }`}
            >
              #{entry.rank}
            </span>
          )}
        </div>

        {/* Clickable Profile Info */}
        <Link
          href={`/profile/${entry.id}`}
          className="flex items-center gap-3 min-w-0 flex-1"
        >
          <UserAvatar
            src={entry.image}
            name={entry.name}
            sizeClass="w-10 h-10"
            ringClass={
              entry.is_me
                ? "ring-2 ring-[#FF5A5F] ring-offset-2 ring-offset-white dark:ring-offset-[#262B3D]"
                : "border border-stone-200 dark:border-[#343B54]"
            }
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 truncate group-hover:text-[#FF5A5F] transition-colors">
                {entry.name}
              </p>
              {entry.is_me && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-[#FF5A5F] text-white shrink-0">
                  {isEn ? "YOU" : "KAMU"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-0.5 text-[11px] font-bold text-stone-500 dark:text-stone-400">
              {metric === "gems" ? (
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-orange-500" />
                  <span className="tabular-nums">{entry.current_streak}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-amber-500 shrink-0" />
                  <span className="tabular-nums">
                    {isEn ? "Best" : "Rekor"}: {entry.longest_streak}
                  </span>
                </span>
              )}
            </div>
          </div>
        </Link>

        {/* Right Side: Quick Follow + Score */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user && !entry.is_me && (
            <button
              type="button"
              disabled={Boolean(togglingIds[entry.id])}
              onClick={(e) => handleToggleFollow(e, entry)}
              title={
                entry.is_following
                  ? isEn
                    ? "Following"
                    : "Mengikuti"
                  : isEn
                  ? "Follow"
                  : "Ikuti"
              }
              className={`p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 transition-all cursor-pointer ${
                entry.is_following
                  ? "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-rose-50 hover:text-[#FF5A5F] dark:hover:bg-rose-950/40"
                  : "bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] hover:bg-[#FF5A5F] hover:text-white"
              }`}
            >
              {togglingIds[entry.id] ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : entry.is_following ? (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isEn ? "Following" : "Mengikuti"}
                  </span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isEn ? "Follow" : "Ikuti"}
                  </span>
                </>
              )}
            </button>
          )}

          <div className="min-w-[72px] sm:min-w-[84px] text-right">
            {renderScoreValue(entry)}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Trophy className="w-4 h-4" />
            <span>{isEn ? "Kawan Mandarin Rankings" : "Kompetisi Kawan Mandarin"}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
            {isEn ? "Leaderboard" : "Papan Peringkat"}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-lg">
            {isEn
              ? "Earn Gems from lessons, flashcards, & videos — or keep your daily streak alive to climb the board."
              : "Kumpulkan Gems dari latihan, flashcard, & nonton video, atau jaga streak harianmu untuk naik peringkat."}
          </p>
        </div>

        {/* Current User Rank Summary OR Guest CTA */}
        {!authLoading && user && data?.currentUser ? (
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border-2 border-amber-200 dark:border-amber-800/70 flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" />
              <div>
                <p className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-400 leading-none">
                  {isEn ? "Your Rank" : "Peringkatmu"}
                </p>
                <p className="text-lg font-extrabold text-stone-900 dark:text-stone-100 tabular-nums leading-tight mt-0.5">
                  #{data.currentUser.rank}
                  <span className="text-xs font-bold text-stone-400 dark:text-stone-500 ml-1">
                    / {data.totalParticipants}
                  </span>
                </p>
              </div>
            </div>
          </div>
        ) : !authLoading && !user ? (
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs sm:text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all shrink-0"
          >
            <LogIn className="w-4 h-4" />
            <span>{isEn ? "Sign in to compete" : "Masuk untuk ikut bersaing"}</span>
          </Link>
        ) : null}
      </div>

      {/* Filter Controls */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Metric Switcher: Gems vs Streak */}
          <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-2xl bg-stone-100 dark:bg-[#1D2130] gap-1">
            <button
              type="button"
              onClick={() => setMetric("gems")}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                metric === "gems"
                  ? "bg-white dark:bg-[#262B3D] text-sky-600 dark:text-sky-400 shadow-xs"
                  : "text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              }`}
            >
              <Gem className="w-4 h-4" />
              <span>{isEn ? "Gems Earned" : "Gems Diperoleh"}</span>
            </button>
            <button
              type="button"
              onClick={() => setMetric("streak")}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                metric === "streak"
                  ? "bg-white dark:bg-[#262B3D] text-orange-600 dark:text-orange-400 shadow-xs"
                  : "text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Streak</span>
            </button>
          </div>

          {/* Scope Switcher: Global vs Following */}
          <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-2xl bg-stone-100 dark:bg-[#1D2130] gap-1">
            <button
              type="button"
              onClick={() => setScope("global")}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                scope === "global"
                  ? "bg-[#FF5A5F] text-white shadow-xs"
                  : "text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>Global</span>
            </button>
            <button
              type="button"
              onClick={() => setScope("following")}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                scope === "following"
                  ? "bg-[#FF5A5F] text-white shadow-xs"
                  : "text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{isEn ? "Following" : "Mengikuti"}</span>
            </button>
          </div>
        </div>

        {/* Sub-bar: Period Filter (for Gems) or Streak info */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-[#343B54]">
          {metric === "gems" ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPeriod("weekly")}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  period === "weekly"
                    ? "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300"
                    : "text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-[#1D2130]"
                }`}
              >
                {isEn ? "This Week" : "Minggu Ini"}
              </button>
              <button
                type="button"
                onClick={() => setPeriod("all_time")}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  period === "all_time"
                    ? "bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300"
                    : "text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-[#1D2130]"
                }`}
              >
                {isEn ? "All Time" : "Sepanjang Waktu"}
              </button>
            </div>
          ) : (
            <p className="text-xs font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span>
                {isEn
                  ? "Ranked by active streak (longest streak breaks ties)"
                  : "Diurutkan berdasarkan streak aktif (rekor terpanjang jadi penentu seri)"}
              </span>
            </p>
          )}

          {metric === "gems" && period === "weekly" && data?.weekStart && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-500 dark:text-stone-400">
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {formatShortDate(data.weekStart, isEn)} –{" "}
                {formatShortDate(data.weekEnd, isEn)} (WIB)
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="h-44 rounded-3xl bg-stone-200/80 dark:bg-[#262B3D] animate-pulse mt-6" />
            <div className="h-52 rounded-3xl bg-stone-200 dark:bg-[#262B3D] animate-pulse" />
            <div className="h-44 rounded-3xl bg-stone-200/80 dark:bg-[#262B3D] animate-pulse mt-6" />
          </div>
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-16 rounded-2xl bg-stone-200/70 dark:bg-[#262B3D] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-rose-200 dark:border-rose-900/60 p-8 text-center space-y-3">
          <p className="text-sm font-extrabold text-stone-800 dark:text-stone-100">
            {error}
          </p>
          <button
            type="button"
            onClick={fetchLeaderboard}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white text-xs font-extrabold cursor-pointer hover:bg-rose-500"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isEn ? "Try Again" : "Coba Lagi"}</span>
          </button>
        </div>
      ) : data?.requiresAuth ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200 dark:border-amber-800/60 p-7 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
              {isEn ? "Compete with Friends" : "Bersaing Bareng Teman"}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              {isEn
                ? "Sign in with Google to view your Following leaderboard and track your rank against friends."
                : "Masuk dengan Google untuk melihat papan peringkat teman yang kamu ikuti dan memantau posisimu."}
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all"
          >
            <LogIn className="w-4 h-4" />
            <span>{isEn ? "Sign In with Google" : "Masuk dengan Google"}</span>
          </Link>
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-8 text-center space-y-2">
          <Trophy className="w-10 h-10 text-stone-300 dark:text-stone-600 mx-auto" />
          <p className="text-sm font-extrabold text-stone-700 dark:text-stone-200">
            {isEn ? "No rankings yet" : "Belum ada data peringkat"}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {isEn
              ? "Start a practice session or flashcard review to appear on the board!"
              : "Mulai latihan atau review flashcard untuk muncul di papan peringkat!"}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Prompt if Following tab has 0 followed friends */}
          {scope === "following" && data && data.followingCount === 0 && (
            <div className="bg-amber-50/80 dark:bg-amber-950/25 rounded-2xl border-2 border-amber-200 dark:border-amber-800/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                    {isEn
                      ? "You aren't following anyone yet"
                      : "Kamu belum mengikuti siapa pun"}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    {isEn
                      ? "Switch to Global and follow other learners to compete together!"
                      : "Buka tab Global lalu ikuti pelajar lain untuk bersaing bersama!"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScope("global")}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
              >
                {isEn ? "Explore Global" : "Lihat Global"}
              </button>
            </div>
          )}

          {/* Top 3 Podium */}
          {showPodium && (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 items-end pt-2">
              {/* Order visually: #2 (left), #1 (center), #3 (right) */}
              {[podiumEntries[1], podiumEntries[0], podiumEntries[2]].map(
                (entry) => {
                  const isFirst = entry.rank === 1;
                  const isSecond = entry.rank === 2;

                  const cardTone = isFirst
                    ? "bg-gradient-to-b from-amber-50 via-white to-white dark:from-amber-950/35 dark:via-[#262B3D] dark:to-[#262B3D] border-amber-300 dark:border-amber-600/70 pt-5 pb-5 sm:pt-6 sm:pb-6 shadow-md shadow-amber-500/10"
                    : isSecond
                    ? "bg-white dark:bg-[#262B3D] border-stone-300 dark:border-stone-500/60 py-4 sm:py-5"
                    : "bg-white dark:bg-[#262B3D] border-orange-200 dark:border-orange-800/60 py-4 sm:py-5";

                  const badgeTone = isFirst
                    ? "bg-amber-400 text-amber-950"
                    : isSecond
                    ? "bg-stone-300 dark:bg-stone-500 text-stone-900 dark:text-white"
                    : "bg-orange-400 text-orange-950";

                  return (
                    <Link
                      key={entry.id}
                      href={`/profile/${entry.id}`}
                      className={`relative rounded-3xl border-2 px-2.5 sm:px-4 flex flex-col items-center text-center transition-transform hover:-translate-y-0.5 ${cardTone} ${
                        entry.is_me
                          ? "ring-2 ring-[#FF5A5F] ring-offset-2 ring-offset-[#F8F7F5] dark:ring-offset-[#191C28]"
                          : ""
                      }`}
                    >
                      {isFirst && (
                        <Crown className="w-6 h-6 sm:w-7 sm:h-7 text-amber-500 fill-amber-400 mb-1.5 drop-shadow-xs" />
                      )}

                      <div className="relative mb-2.5">
                        <UserAvatar
                          src={entry.image}
                          name={entry.name}
                          sizeClass={
                            isFirst
                              ? "w-14 h-14 sm:w-20 sm:h-20"
                              : "w-12 h-12 sm:w-16 sm:h-16"
                          }
                          ringClass={
                            isFirst
                              ? "ring-3 ring-amber-400"
                              : isSecond
                              ? "ring-2 ring-stone-300 dark:ring-stone-500"
                              : "ring-2 ring-orange-300 dark:ring-orange-600"
                          }
                        />
                        <span
                          className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold shadow-xs ${badgeTone}`}
                        >
                          #{entry.rank}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100 line-clamp-1 w-full mt-1">
                        {entry.name}
                      </p>

                      {entry.is_me && (
                        <span className="mt-0.5 px-1.5 py-0.2 rounded-md text-[9px] font-extrabold bg-[#FF5A5F] text-white">
                          {isEn ? "YOU" : "KAMU"}
                        </span>
                      )}

                      <div className="mt-2 px-2.5 py-1 rounded-xl bg-stone-50 dark:bg-[#1D2130] border border-stone-200/80 dark:border-[#343B54]">
                        {renderScoreValue(entry, true)}
                      </div>

                      <p className="mt-1.5 inline-flex items-center justify-center gap-1 text-[10px] font-bold text-stone-400 dark:text-stone-500 tabular-nums">
                        {metric === "gems" ? (
                          <>
                            <Flame className="w-3 h-3 text-orange-500 shrink-0" />
                            <span>{entry.current_streak}</span>
                          </>
                        ) : (
                          <>
                            <Trophy className="w-3 h-3 text-amber-500 shrink-0" />
                            <span>
                              {isEn ? "Best" : "Rekor"} {entry.longest_streak}
                            </span>
                          </>
                        )}
                      </p>
                    </Link>
                  );
                }
              )}
            </div>
          )}

          {/* Remaining List */}
          {listEntries.length > 0 && (
            <div className="space-y-2">{listEntries.map(renderRankRow)}</div>
          )}

          {/* Pinned Current User Row if outside top 50 */}
          {isCurrentUserOutsideList && data?.currentUser && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-center gap-1.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-stone-300 dark:bg-stone-600" />
                <span className="w-1.5 h-1.5 rounded-full bg-stone-300 dark:bg-stone-600" />
                <span className="w-1.5 h-1.5 rounded-full bg-stone-300 dark:bg-stone-600" />
              </div>
              {renderRankRow(data.currentUser)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
