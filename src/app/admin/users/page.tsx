"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Gem,
  RefreshCw,
  Search,
  ShieldAlert,
  User,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { AdminUserRecord } from "@/app/api/admin/users/route";

interface UsersSummary {
  totalUsers: number;
  googleUsers: number;
  active24h: number;
  active7d: number;
}

const USERS_PER_PAGE = 15;

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Belum ada sesi";
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "-";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} bulan lalu`;
  return `${Math.floor(diffMonth / 12)} tahun lalu`;
}

function formatFullDateTimeWib(iso: string | null): string {
  if (!iso) return "-";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(dt);
}

function formatShortDateWib(iso: string | null): string {
  if (!iso) return "-";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(dt);
}

export default function AdminUsersPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [summary, setSummary] = useState<UsersSummary>({
    totalUsers: 0,
    googleUsers: 0,
    active24h: 0,
    active7d: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "google" | "active7d">(
    "all"
  );
  const [page, setPage] = useState(1);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Gagal memuat data pengguna.");
      }
      const json = await res.json();
      setUsers(Array.isArray(json.users) ? json.users : []);
      if (json.summary) setSummary(json.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data pengguna."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    loadUsers();
  }, [authLoading, isAdmin, loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();

    return users.filter((u) => {
      if (filterMode === "google" && !u.providers.includes("google")) {
        return false;
      }
      if (filterMode === "active7d") {
        const ts = u.last_active_at || u.last_login_at;
        if (!ts || now - new Date(ts).getTime() > sevenDaysMs) return false;
      }
      if (q) {
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, searchQuery, filterMode]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, filterMode]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredUsers.length / USERS_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (safePage - 1) * USERS_PER_PAGE,
    safePage * USERS_PER_PAGE
  );

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-8 w-56 bg-stone-200 dark:bg-[#262B3D] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-stone-200 dark:bg-[#262B3D] animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white dark:bg-[#262B3D] border border-stone-200 dark:border-[#343B54] animate-pulse" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border-2 border-amber-200 dark:border-amber-800">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Khusus Admin
        </h1>
        <Link
          href="/admin"
          className="inline-flex items-center px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500"
        >
          Kembali ke Panel Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Panel Admin
          </Link>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#FF5A5F]" />
            <span>Daftar Pengguna</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            Pantau akun Google yang login, waktu terakhir login, dan aktivitas belajar mereka.
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Muat Ulang
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-4 shadow-xs">
          <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
            Total Akun
          </p>
          <p className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums mt-1">
            {summary.totalUsers}
          </p>
        </div>
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-4 shadow-xs">
          <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
            Login Google
          </p>
          <p className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 tabular-nums mt-1">
            {summary.googleUsers}
          </p>
        </div>
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-4 shadow-xs">
          <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
            Aktif 24 Jam
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {summary.active24h}
          </p>
        </div>
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-4 shadow-xs">
          <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider">
            Aktif 7 Hari
          </p>
          <p className="text-2xl font-extrabold text-[#FF5A5F] tabular-nums mt-1">
            {summary.active7d}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "all", label: "Semua" },
              { id: "google", label: "Google" },
              { id: "active7d", label: "Aktif 7 Hari" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                filterMode === tab.id
                  ? "bg-[#FF5A5F] text-white shadow-xs"
                  : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau email..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F]"
          />
        </div>
      </div>

      {error ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-rose-200 dark:border-rose-900/60 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
            {error}
          </p>
          <button
            type="button"
            onClick={loadUsers}
            className="px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      ) : paginatedUsers.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-stone-400 mx-auto" />
          <p className="font-bold text-stone-800 dark:text-stone-100">
            Tidak ada pengguna yang cocok
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] overflow-hidden shadow-xs">
            <div className="divide-y divide-stone-100 dark:divide-[#343B54]">
              {paginatedUsers.map((u) => {
                const isGoogle = u.providers.includes("google");
                const lastSeenTs = u.last_active_at || u.last_login_at;
                return (
                  <div
                    key={u.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-stone-50/70 dark:hover:bg-[#1D2130]/50 transition-colors"
                  >
                    {/* Left: Avatar + Name + Email */}
                    <div className="flex items-center gap-3 min-w-0">
                      <Link
                        href={`/profile/${u.id}`}
                        className="w-10 h-10 rounded-full overflow-hidden bg-stone-200 dark:bg-[#1D2130] flex items-center justify-center shrink-0 border border-stone-200 dark:border-[#343B54]"
                      >
                        {u.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={u.image}
                            alt={u.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-stone-500" />
                        )}
                      </Link>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Link
                            href={`/profile/${u.id}`}
                            className="font-extrabold text-sm text-stone-900 dark:text-stone-100 hover:text-[#FF5A5F] truncate"
                          >
                            {u.name}
                          </Link>
                          {u.role === "admin" && (
                            <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F] rounded-md">
                              ADMIN
                            </span>
                          )}
                          {isGoogle && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 rounded-md">
                              Google
                            </span>
                          )}
                          {u.active_sessions > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-md">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Sesi Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                          {u.email}
                        </p>
                        <p className="text-[11px] text-stone-400 mt-0.5">
                          Gabung: {formatShortDateWib(u.created_at)}
                        </p>
                      </div>
                    </div>

                    {/* Right: Last Login + Gamification Stats */}
                    <div className="flex flex-wrap sm:flex-col items-start sm:items-end justify-between gap-1.5 shrink-0 pl-13 sm:pl-0">
                      <div
                        title={
                          lastSeenTs
                            ? `${formatFullDateTimeWib(lastSeenTs)} WIB`
                            : undefined
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-700 dark:text-stone-200"
                      >
                        <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span>{formatRelativeTime(lastSeenTs)}</span>
                      </div>
                      <p className="text-[11px] text-stone-400 tabular-nums">
                        {lastSeenTs
                          ? `${formatFullDateTimeWib(lastSeenTs)} WIB`
                          : "Belum pernah login"}
                      </p>
                      <div className="flex items-center gap-2.5 text-[11px] font-extrabold tabular-nums pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[#FF5A5F]">
                          <Flame className="w-3.5 h-3.5" />
                          {u.current_streak}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                          <Gem className="w-3.5 h-3.5" />
                          {u.gems}
                        </span>
                        <span className="text-stone-400 font-bold">
                          {u.words_count} kata
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <p className="text-xs font-bold text-stone-400 tabular-nums">
                Halaman {safePage} dari {totalPages} ({filteredUsers.length}{" "}
                pengguna)
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold border border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] hover:text-[#FF5A5F] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold border border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] hover:text-[#FF5A5F] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <span className="hidden sm:inline">Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
