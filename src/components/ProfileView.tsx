"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  Loader2,
  LogIn,
  Search,
  Trophy,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";

interface ProfileUserItem {
  id: string;
  name: string;
  image: string | null;
  current_streak: number;
  is_following: boolean;
}

interface ProfileResponse {
  profile: {
    id: string;
    name: string;
    email: string | null;
    image: string | null;
    role: string;
    joinedAt: string;
    isMe: boolean;
    isFollowing: boolean;
  };
  stats: {
    currentStreak: number;
    longestStreak: number;
    gems: number;
    wordsCount: number;
    completedStages: number;
  };
  counts: {
    followers: number;
    following: number;
  };
  followers: ProfileUserItem[];
  following: ProfileUserItem[];
}

interface ProfileViewProps {
  targetUserId?: string;
}

function UserAvatar({
  src,
  name,
  sizeClass,
  iconClass,
  fallbackClass,
}: {
  src: string | null | undefined;
  name: string;
  sizeClass: string;
  iconClass: string;
  fallbackClass: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover border-2 border-stone-200 dark:border-[#343B54] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${fallbackClass} rounded-full flex items-center justify-center shrink-0`}
    >
      <User className={iconClass} />
    </div>
  );
}

export function ProfileView({ targetUserId }: ProfileViewProps) {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "following" | "followers" | "discover"
  >("following");
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  // Discover users state
  const [searchQuery, setSearchQuery] = useState("");
  const [discoverUsers, setDiscoverUsers] = useState<ProfileUserItem[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);

  const reqSeqRef = useRef(0);

  const loadProfile = useCallback(
    async (silent = false) => {
      if (!targetUserId && !user) {
        setData(null);
        setLoading(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      if (!silent) {
        setLoading(true);
        setNotFound(false);
        setLoadError(null);
      }

      const url = targetUserId
        ? `/api/profile?userId=${encodeURIComponent(targetUserId)}`
        : "/api/profile";

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(url, { cache: "no-store" });
          if (seq !== reqSeqRef.current) return;

          if (res.status === 404) {
            setNotFound(true);
            setData(null);
            setLoading(false);
            return;
          }
          if (!res.ok) {
            if (attempt === 0) continue;
            const errJson = await res.json().catch(() => null);
            if (!silent) {
              setLoadError(errJson?.error || "Gagal memuat profil");
              setData(null);
            }
            setLoading(false);
            return;
          }

          const json = (await res.json()) as ProfileResponse;
          if (seq !== reqSeqRef.current) return;
          setData(json);
          setNotFound(false);
          setLoadError(null);
          setLoading(false);
          return;
        } catch {
          if (seq !== reqSeqRef.current) return;
          if (attempt === 0) continue;
          if (!silent) {
            setLoadError("Gagal terhubung ke server");
            setData(null);
          }
          setLoading(false);
        }
      }
    },
    [targetUserId, user]
  );

  useEffect(() => {
    if (authLoading) return;
    loadProfile(false);
  }, [authLoading, loadProfile]);

  // Fetch discover list when tab is open
  useEffect(() => {
    if (activeTab !== "discover" || !user) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setDiscoverLoading(true);
      try {
        const res = await fetch(
          `/api/profile/users?q=${encodeURIComponent(searchQuery.trim())}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (!cancelled && Array.isArray(json.users)) {
          setDiscoverUsers(json.users);
        }
      } finally {
        if (!cancelled) setDiscoverLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, searchQuery, user]);

  const handleToggleFollow = async (targetId: string) => {
    if (!user) {
      toast.info("Masuk dulu untuk mengikuti pengguna.");
      return;
    }
    if (togglingIds.has(targetId)) return;

    setTogglingIds((prev) => new Set(prev).add(targetId));
    try {
      const res = await fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: targetId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        toast.error(err?.error || "Gagal memproses.");
        return;
      }
      const json = (await res.json()) as { following: boolean };

      setDiscoverUsers((prev) =>
        prev.map((u) =>
          u.id === targetId ? { ...u, is_following: json.following } : u
        )
      );

      // Update profile data in-place without flashing loading skeleton
      setData((prev) => {
        if (!prev) return prev;
        const nextFollowers = prev.followers.map((u) =>
          u.id === targetId ? { ...u, is_following: json.following } : u
        );
        const nextFollowing = prev.following.map((u) =>
          u.id === targetId ? { ...u, is_following: json.following } : u
        );
        const isTargetProfile = prev.profile.id === targetId;
        const delta = json.following ? 1 : -1;

        return {
          ...prev,
          profile: isTargetProfile
            ? { ...prev.profile, isFollowing: json.following }
            : prev.profile,
          counts: {
            followers: isTargetProfile
              ? Math.max(0, prev.counts.followers + delta)
              : prev.counts.followers,
            following: prev.profile.isMe
              ? Math.max(0, prev.counts.following + delta)
              : prev.counts.following,
          },
          followers: nextFollowers,
          following: nextFollowing,
        };
      });

      // Silently sync accurate lists in background (no skeleton flash)
      loadProfile(true);
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
    }
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="h-36 rounded-3xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!targetUserId && !user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] flex items-center justify-center mx-auto border-2 border-rose-200 dark:border-rose-900">
          <User className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Masuk dulu ya
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Lihat profil, rekor streak, dan kawan belajarmu.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 transition-all"
        >
          <LogIn className="w-4 h-4" />
          Masuk dengan Google
        </Link>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          {loadError}
        </h1>
        <button
          type="button"
          onClick={() => loadProfile(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-extrabold cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Profil tidak ditemukan
        </h1>
        <Link
          href={user ? `/profile/${user.id}` : "/"}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-extrabold"
        >
          <ArrowLeft className="w-4 h-4" />
          {user ? "Kembali ke Profil" : "Kembali ke Beranda"}
        </Link>
      </div>
    );
  }

  const { profile, stats, counts, followers, following } = data;
  const joinedLabel = new Date(profile.joinedAt).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

  const activeList =
    activeTab === "following"
      ? following
      : activeTab === "followers"
      ? followers
      : discoverUsers;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {!profile.isMe && (
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Profil Saya
        </Link>
      )}

      {/* Profile Header Card */}
      <section className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <UserAvatar
            src={profile.image}
            name={profile.name}
            sizeClass="w-16 h-16 sm:w-20 sm:h-20"
            iconClass="w-8 h-8"
            fallbackClass="bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] border-2 border-rose-200 dark:border-rose-900"
          />

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100 truncate">
                {profile.name}
              </h1>
              {profile.role === "admin" && (
                <span className="px-2 py-0.5 text-[10px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F] rounded-md">
                  ADMIN
                </span>
              )}
            </div>

            <p className="text-xs font-semibold text-stone-400 dark:text-stone-500">
              Bergabung {joinedLabel}
            </p>

            {/* Following & Followers inline counts */}
            <div className="flex items-center gap-4 pt-1 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setActiveTab("following")}
                className="font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors cursor-pointer"
              >
                <strong className="font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                  {counts.following}
                </strong>{" "}
                Following
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("followers")}
                className="font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors cursor-pointer"
              >
                <strong className="font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
                  {counts.followers}
                </strong>{" "}
                Followers
              </button>
            </div>
          </div>
        </div>

        {/* Follow button when viewing another user */}
        {!profile.isMe && user && (
          <button
            type="button"
            disabled={togglingIds.has(profile.id)}
            onClick={() => handleToggleFollow(profile.id)}
            className={`shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer disabled:opacity-60 ${
              profile.isFollowing
                ? "bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60"
                : "bg-[#FF5A5F] hover:bg-rose-500 text-white border-b-4 border-rose-700 active:border-b-0 active:translate-y-0.5"
            }`}
          >
            {togglingIds.has(profile.id) ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : profile.isFollowing ? (
              <>
                <UserCheck className="w-4 h-4" />
                Mengikuti
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                Ikuti
              </>
            )}
          </button>
        )}
      </section>

      {/* Stats Grid (includes Rekor Streak!) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-stone-400 uppercase tracking-wide">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            Streak
          </div>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {stats.currentStreak}{" "}
            <span className="text-xs font-bold text-stone-400">hari</span>
          </p>
        </div>

        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-stone-400 uppercase tracking-wide">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            Rekor Streak
          </div>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {stats.longestStreak}{" "}
            <span className="text-xs font-bold text-stone-400">hari</span>
          </p>
        </div>

        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-stone-400 uppercase tracking-wide">
            <BookOpen className="w-3.5 h-3.5 text-[#FF5A5F]" />
            Kosakata
          </div>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {stats.wordsCount}{" "}
            <span className="text-xs font-bold text-stone-400">kata</span>
          </p>
        </div>

        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border-2 border-stone-200 dark:border-[#343B54] p-4 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-stone-400 uppercase tracking-wide">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Latihan
          </div>
          <p className="text-xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {stats.completedStages}{" "}
            <span className="text-xs font-bold text-stone-400">selesai</span>
          </p>
        </div>
      </section>

      {/* Following / Followers / Cari Kawan Card */}
      <section className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-4 sm:p-5 space-y-4 shadow-xs">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-stone-100 dark:bg-[#1D2130]">
          <button
            type="button"
            onClick={() => setActiveTab("following")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              activeTab === "following"
                ? "bg-[#FF5A5F] text-white shadow-xs"
                : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            Following ({counts.following})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("followers")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              activeTab === "followers"
                ? "bg-[#FF5A5F] text-white shadow-xs"
                : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
            }`}
          >
            Followers ({counts.followers})
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setActiveTab("discover")}
              className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                activeTab === "discover"
                  ? "bg-[#FF5A5F] text-white shadow-xs"
                  : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              Cari Teman
            </button>
          )}
        </div>

        {/* Search input for Cari Teman */}
        {activeTab === "discover" && user && (
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama teman..."
              className="w-full pl-10 pr-3.5 py-2.5 text-sm font-medium rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#FF5A5F]"
            />
          </div>
        )}

        {/* List */}
        {activeTab === "discover" && discoverLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-2xl bg-stone-100 dark:bg-[#1D2130] animate-pulse"
              />
            ))}
          </div>
        ) : activeList.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Users className="w-8 h-8 text-stone-300 dark:text-stone-600 mx-auto" />
            <p className="text-sm font-bold text-stone-600 dark:text-stone-300">
              {activeTab === "following"
                ? "Belum mengikuti siapa pun"
                : activeTab === "followers"
                ? "Belum ada followers"
                : "Pengguna tidak ditemukan"}
            </p>
            {activeTab === "following" && user && (
              <button
                type="button"
                onClick={() => setActiveTab("discover")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Cari Teman
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-[#343B54]">
            {activeList.map((item) => {
              const isSelfItem = user?.id === item.id;
              const isBusy = togglingIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <Link
                    href={`/profile/${item.id}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <UserAvatar
                      src={item.image}
                      name={item.name || "Pelajar"}
                      sizeClass="w-10 h-10"
                      iconClass="w-4 h-4"
                      fallbackClass="bg-stone-100 dark:bg-[#1D2130] text-stone-500 border border-stone-200 dark:border-[#343B54]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100 group-hover:text-[#FF5A5F] transition-colors truncate">
                        {item.name || "Pelajar"}
                      </p>
                      <p className="text-[11px] font-bold text-stone-400 inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-orange-500" />
                        {item.current_streak} hari
                      </p>
                    </div>
                  </Link>

                  {user && !isSelfItem && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleFollow(item.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60 ${
                        item.is_following
                          ? "bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60"
                          : "bg-[#FF5A5F] hover:bg-rose-500 text-white"
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : item.is_following ? (
                        "Mengikuti"
                      ) : (
                        "Ikuti"
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
