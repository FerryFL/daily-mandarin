"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  Gamepad2,
  Home,
  Layers,
  LogIn,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Trophy,
  User,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";
import { usePreferences } from "@/components/PreferencesProvider";
import { StreakMenu } from "@/components/StreakMenu";

export function Navbar() {
  const pathname = usePathname();
  const { user, isAdmin, loading, signOut } = useAuth();
  const { theme, toggleTheme, hskVersion, t } = usePreferences();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const isWatchPage = pathname.startsWith("/watch/");

  // Close account popover automatically on route change
  useEffect(() => {
    setAccountOpen(false);
  }, [pathname]);

  // Close account popover on outside click or Escape key
  useEffect(() => {
    if (!accountOpen) return;
    const onClick = (e: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(e.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const isRouteActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const sidebarLinkClass = (href: string) => {
    const active = isRouteActive(href);
    return `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-extrabold transition-all ${
      active
        ? "bg-[#FF5A5F] text-white shadow-xs"
        : "text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1D2130]"
    }`;
  };

  const mobileDockItems = [
    { href: "/", label: "Beranda", icon: Home },
    { href: "/hsk", label: "HSK", icon: BookOpen },
    { href: "/practice", label: "Latihan", icon: Gamepad2 },
    { href: "/flashcards", label: "Flashcard", icon: Layers },
    { href: "/bookmarks", label: "Simpan", icon: Bookmark },
  ];

  return (
    <>
      {/* Mobile-only Top Header (hidden on desktop since everything lives in the right sidebar) */}
      <header className="md:hidden sticky top-0 z-40 bg-[#F8F7F5]/90 dark:bg-[#1E2230]/92 backdrop-blur-md border-b-2 border-stone-200 dark:border-[#343B54]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="w-10 h-10 rounded-2xl bg-[#FF5A5F] text-white flex items-center justify-center shadow-sm border-b-4 border-rose-800 group-hover:scale-105 group-active:translate-y-0.5 transition-all p-1">
              <BrandLogo className="w-full h-full" />
            </span>
            <div className="leading-tight min-w-0">
              <span className="font-extrabold text-stone-900 dark:text-stone-100 tracking-tight text-sm sm:text-base block truncate">
                Kawan Mandarin
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-stone-500 dark:text-stone-400 block truncate">
                {t.tagline}
              </span>
            </div>
          </Link>

          {/* Right Side: Streak & Gems + Mobile Trophy + Mobile-only Account / Login */}
          <div className="flex items-center gap-2">
            {/* Mobile-only Leaderboard Trophy Shortcut */}
            <Link
              href="/leaderboard"
              aria-label={t.navLeaderboard}
              title={t.navLeaderboard}
              className={`md:hidden p-2 rounded-2xl border-2 transition-colors ${
                isRouteActive("/leaderboard")
                  ? "bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-600 dark:text-amber-300"
                  : "border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-amber-500 hover:border-amber-400"
              }`}
            >
              <Trophy className="w-4 h-4" />
            </Link>

            {/* Streak & Gems (only shown when logged in) */}
            <StreakMenu />

            {/* Mobile-only Guest Controls */}
            {!loading && !user && (
              <div className="md:hidden flex items-center gap-1.5">
                <Link
                  href="/setting"
                  aria-label="Pengaturan"
                  className="p-2 rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] transition-colors"
                >
                  <Settings className="w-4 h-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-sm"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {t.signIn}
                </Link>
              </div>
            )}

            {/* Mobile-only User Avatar Popover */}
            {!loading && user && (
              <div ref={accountRef} className="md:hidden relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((v) => !v)}
                  aria-label="Menu akun"
                  aria-expanded={accountOpen}
                  className="w-9 h-9 rounded-full overflow-hidden border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] bg-white dark:bg-[#262B3D] flex items-center justify-center transition-colors cursor-pointer"
                >
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-stone-600 dark:text-stone-300" />
                  )}
                </button>

                {accountOpen && (
                  <div className="absolute right-0 mt-2.5 w-60 rounded-3xl bg-white dark:bg-[#23283A] border border-stone-200 dark:border-[#343B54] shadow-2xl p-3 z-50 space-y-2">
                    <Link
                      href={`/profile/${user.id}`}
                      onClick={() => setAccountOpen(false)}
                      className="block px-2.5 py-2 rounded-2xl bg-stone-50 dark:bg-[#1B1F2E] hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                          {user.name || "Pelajar"}
                        </p>
                        {isAdmin && (
                          <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F] rounded-md shrink-0">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        Lihat profil
                      </p>
                    </Link>

                    <Link
                      href="/shop"
                      onClick={() => setAccountOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1B1F2E]"
                    >
                      <ShoppingBag className="w-4 h-4 text-sky-500" />
                      Toko Gems
                    </Link>

                    <Link
                      href="/setting"
                      onClick={() => setAccountOpen(false)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1B1F2E]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Settings className="w-4 h-4 text-[#FF5A5F]" />
                        Pengaturan
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F]">
                        HSK {hskVersion}
                      </span>
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setAccountOpen(false)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1B1F2E]"
                      >
                        <ShieldCheck className="w-4 h-4 text-stone-500" />
                        Panel Admin
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1B1F2E] cursor-pointer"
                    >
                      <span>{theme === "dark" ? "Mode Gelap" : "Mode Terang"}</span>
                      {theme === "dark" ? (
                        <Sun className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Moon className="w-4 h-4 text-stone-600" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        signOut();
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] text-xs font-extrabold cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      {t.signOut}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Desktop Always-Visible Full-Height Right Sidebar (Logo + Streak/Gems + Nav + Account) */}
      <aside
        aria-label="Navigasi desktop"
        className="hidden md:flex fixed top-0 right-0 bottom-0 w-72 lg:w-80 z-30 bg-white/95 dark:bg-[#23283A]/95 backdrop-blur-md border-l-2 border-stone-200 dark:border-[#343B54] flex-col justify-between"
      >
        {/* Sidebar Top: Brand Logo + Streak & Gems */}
        <div className="p-4 border-b border-stone-200 dark:border-[#343B54] space-y-3.5 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="w-10 h-10 rounded-2xl bg-[#FF5A5F] text-white flex items-center justify-center shadow-sm border-b-4 border-rose-800 group-hover:scale-105 group-active:translate-y-0.5 transition-all shrink-0 p-1">
              <BrandLogo className="w-full h-full" />
            </span>
            <div className="leading-tight min-w-0">
              <span className="font-extrabold text-stone-900 dark:text-stone-100 tracking-tight text-base block truncate">
                Kawan Mandarin
              </span>
              <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 block truncate">
                {t.tagline}
              </span>
            </div>
          </Link>

          <StreakMenu fullWidth />
        </div>

        {/* Sidebar Middle: Scrollable Navigation */}
        <div className="p-3.5 flex-1 overflow-y-auto">
          <nav className="space-y-1">
            <Link href="/" className={sidebarLinkClass("/")}>
              <Home className="w-4 h-4 shrink-0" />
              Beranda
            </Link>
            <Link href="/hsk" className={sidebarLinkClass("/hsk")}>
              <BookOpen className="w-4 h-4 shrink-0" />
              {hskVersion === "3.0" ? "Kosakata HSK 1–9" : "Kosakata HSK 1–6"}
            </Link>
            <Link href="/practice" className={sidebarLinkClass("/practice")}>
              <Gamepad2 className="w-4 h-4 shrink-0" />
              Latihan
            </Link>
            <Link
              href="/flashcards"
              className={sidebarLinkClass("/flashcards")}
            >
              <Layers className="w-4 h-4 shrink-0" />
              Flashcard
            </Link>
            <Link href="/bookmarks" className={sidebarLinkClass("/bookmarks")}>
              <Bookmark className="w-4 h-4 shrink-0" />
              {t.navBookmarks}
            </Link>
            <Link
              href="/leaderboard"
              className={sidebarLinkClass("/leaderboard")}
            >
              <Trophy className="w-4 h-4 shrink-0" />
              {t.navLeaderboard}
            </Link>
            <Link href="/shop" className={sidebarLinkClass("/shop")}>
              <ShoppingBag className="w-4 h-4 shrink-0" />
              Toko Gems
            </Link>
            <Link
              href="/setting"
              className={`${sidebarLinkClass("/setting")} justify-between`}
            >
              <span className="flex items-center gap-3">
                <Settings className="w-4 h-4 shrink-0" />
                Pengaturan
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isRouteActive("/setting")
                    ? "bg-white/20 text-white"
                    : "bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F]"
                }`}
              >
                HSK {hskVersion}
              </span>
            </Link>
            {isAdmin && (
              <Link href="/admin" className={sidebarLinkClass("/admin")}>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Panel Admin
              </Link>
            )}
          </nav>
        </div>

        {/* Sidebar Footer: Theme + Profile / Login + Sign Out */}
        <div className="p-3.5 border-t border-stone-200 dark:border-[#343B54] space-y-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-extrabold text-stone-700 dark:text-stone-200 cursor-pointer hover:border-[#FF5A5F]/50 transition-colors"
          >
            <span>{theme === "dark" ? "Mode Gelap" : "Mode Terang"}</span>
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-stone-600" />
            )}
          </button>

          {loading ? (
            <div className="h-12 rounded-2xl bg-stone-100 dark:bg-[#1D2130] animate-pulse" />
          ) : user ? (
            <Link
              href={`/profile/${user.id}`}
              className={`p-2.5 rounded-2xl border flex items-center gap-2.5 transition-colors ${
                isRouteActive("/profile")
                  ? "bg-rose-50/70 dark:bg-rose-950/30 border-[#FF5A5F]"
                  : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F]/60"
              }`}
            >
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.image}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-stone-200 dark:bg-[#262B3D] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-stone-500" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                    {user.name || "Pelajar"}
                  </p>
                  {isAdmin && (
                    <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F] rounded-md shrink-0">
                      ADMIN
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  Lihat profil
                </p>
              </div>
            </Link>
          ) : (
            <Link
              href="/login"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-sm font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 transition-all shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              {t.signInWithGoogle}
            </Link>
          )}

          {user && (
            <button
              type="button"
              onClick={signOut}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] text-xs font-extrabold hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t.signOut}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Full-Width Bottom Navigation Bar (hidden on desktop and on /watch/* detail page) */}
      {!isWatchPage && (
        <nav
          aria-label="Navigasi utama mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#23283A]/95 backdrop-blur-md border-t-2 border-stone-200 dark:border-[#343B54] shadow-[0_-6px_24px_rgba(0,0,0,0.08)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="px-2.5 py-3 grid grid-cols-5 gap-1.5">
            {mobileDockItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl transition-all ${
                    active
                      ? "bg-[#FF5A5F] text-white shadow-sm"
                      : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                  }`}
                >
                  <Icon className="w-[22px] h-[22px] shrink-0" />
                  <span className="text-[11px] font-extrabold leading-none truncate">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
