"use client";

import React from "react";
import Link from "next/link";
import {
  Flame,
  Gem,
  Loader2,
  Lock,
  LogIn,
  Shield,
  ShoppingBag,
  Snowflake,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useGamification } from "@/components/GamificationProvider";

export default function ShopPage() {
  const { user, loading: authLoading } = useAuth();
  const { data, loading, buyingFreeze, buyFreeze } = useGamification();

  const isMaxFreeze = data ? data.streak_freezes >= data.max_freezes : false;
  const canAffordFreeze = data ? data.gems >= data.freeze_cost : false;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <ShoppingBag className="w-4 h-4" />
            <span>Toko Daily Mandarin</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
            Tukar Gems Kamu
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-lg">
            Gunakan Gems dari latihan, flashcard, dan nonton video untuk
            melindungi streak belajarmu.
          </p>
        </div>

        {/* User Wallet Summary */}
        {user && data && (
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border-2 border-sky-200 dark:border-sky-800/70 flex items-center gap-2">
              <Gem className="w-5 h-5 text-sky-500 dark:text-sky-400 fill-sky-400/30" />
              <div>
                <p className="text-[10px] font-extrabold uppercase text-sky-600 dark:text-sky-400 leading-none">
                  Saldo Gems
                </p>
                <p className="text-lg font-extrabold text-sky-700 dark:text-sky-200 tabular-nums leading-tight mt-0.5">
                  {data.gems}
                </p>
              </div>
            </div>

            <div className="px-4 py-2.5 rounded-2xl bg-cyan-50 dark:bg-cyan-950/40 border-2 border-cyan-200 dark:border-cyan-800/70 flex items-center gap-2">
              <Snowflake className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />
              <div>
                <p className="text-[10px] font-extrabold uppercase text-cyan-700 dark:text-cyan-400 leading-none">
                  Freeze
                </p>
                <p className="text-lg font-extrabold text-cyan-800 dark:text-cyan-200 tabular-nums leading-tight mt-0.5">
                  {data.streak_freezes}/{data.max_freezes}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Login Prompt for Guests */}
      {!authLoading && !user && (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200 dark:border-amber-800/60 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
              Masuk untuk Menggunakan Toko
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              Fitur Streak, Gems, dan Streak Freeze hanya tersedia untuk akun
              yang sudah login.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all"
          >
            <LogIn className="w-4 h-4" />
            Masuk dengan Google
          </Link>
        </div>
      )}

      {/* Main Shop Section: Power-Ups */}
      <div className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400 px-1">
          Perlindungan Streak
        </h2>

        {user && loading && !data ? (
          <div className="h-44 rounded-3xl bg-stone-200 dark:bg-[#262B3D] animate-pulse" />
        ) : (
          <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-sky-200 dark:border-sky-800/70 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-400 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-sky-500/25 shrink-0">
                <Snowflake className="w-9 h-9" />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-extrabold text-stone-900 dark:text-stone-100">
                    Streak Freeze
                  </h3>
                  {user && data && (
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-xs font-extrabold tabular-nums">
                      Dimiliki: {data.streak_freezes} / {data.max_freezes}
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm font-medium text-stone-600 dark:text-stone-300 max-w-md leading-relaxed">
                  Melindungi streak kamu secara otomatis jika kamu lupa belajar
                  selama 2 hari berturut-turut. Streak tidak akan reset ke 0!
                </p>

                <div className="flex items-center gap-3 pt-1 text-[11px] font-bold text-stone-500 dark:text-stone-400">
                  <span className="inline-flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-sky-500" />
                    Aktif otomatis saat dibutuhkan
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    Maksimal simpan {data?.max_freezes ?? 2}
                  </span>
                </div>
              </div>
            </div>

            <div className="sm:w-48 shrink-0 flex flex-col gap-2">
              <button
                type="button"
                disabled={
                  !user ||
                  !data ||
                  buyingFreeze ||
                  isMaxFreeze ||
                  !canAffordFreeze
                }
                onClick={buyFreeze}
                className={`w-full py-3 px-4 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                  !user || !data || isMaxFreeze || !canAffordFreeze
                    ? "bg-stone-200 dark:bg-[#1D2130] text-stone-400 dark:text-stone-500 cursor-not-allowed"
                    : "bg-sky-500 hover:bg-sky-400 text-white border-b-4 border-sky-700 active:border-b-0 active:translate-y-0.5 cursor-pointer shadow-md shadow-sky-500/20"
                }`}
              >
                {buyingFreeze ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : !user ? (
                  <span>Login Dulu</span>
                ) : isMaxFreeze ? (
                  <span>Slot Penuh ({data?.max_freezes}/{data?.max_freezes})</span>
                ) : (
                  <>
                    <span>Beli</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/15">
                      <Gem className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {data?.freeze_cost ?? 120}
                      </span>
                    </span>
                  </>
                )}
              </button>

              {user && data && !isMaxFreeze && !canAffordFreeze && (
                <p className="text-[11px] font-bold text-center text-stone-500 dark:text-stone-400">
                  Kurang {data.freeze_cost - data.gems} Gems lagi.{" "}
                  <Link
                    href="/practice"
                    className="text-[#FF5A5F] hover:underline"
                  >
                    Cari di Latihan →
                  </Link>
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Coming Soon Teaser */}
      <div className="space-y-3 pt-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-stone-400 dark:text-stone-500 px-1">
          Segera Hadir
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 opacity-70">
          <div className="p-4 rounded-2xl bg-stone-100/80 dark:bg-[#1D2130] border border-dashed border-stone-300 dark:border-[#343B54] flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-stone-200 dark:bg-[#262B3D] text-stone-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                <span>Item Baru Lainnya</span>
                <Lock className="w-3.5 h-3.5 text-stone-400" />
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Power-up latihan, tema profil, dan bonus lainnya sedang disiapkan.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
