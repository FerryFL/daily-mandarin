"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  Home,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";

export function Navbar() {
  const pathname = usePathname();
  const { user, isAdmin, loading, signOut } = useAuth();
  const { theme, toggleTheme, t } = usePreferences();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close drawer automatically on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Prevent body scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const navLinkClass = (href: string) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-sm font-bold transition-all ${
      active
        ? "bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] border-2 border-rose-200 dark:border-rose-900/70 shadow-xs"
        : "text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#262B3D] border-2 border-transparent"
    }`;
  };

  const mobileLinkClass = (href: string) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return `flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-extrabold transition-all ${
      active
        ? "bg-[#FF5A5F] text-white shadow-xs"
        : "text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1D2130]"
    }`;
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#F8F7F5]/90 dark:bg-[#1E2230]/92 backdrop-blur-md border-b-2 border-stone-200 dark:border-[#343B54]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <Link href="/" className="flex items-center gap-2.5 group">
              <span className="w-10 h-10 rounded-2xl bg-[#FF5A5F] text-white flex items-center justify-center font-extrabold text-xl hanzi-font shadow-sm border-b-4 border-rose-800 group-hover:scale-105 group-active:translate-y-0.5 transition-all">
                中
              </span>
              <div className="leading-tight">
                <span className="font-extrabold text-stone-900 dark:text-stone-100 tracking-tight text-base block">
                  Daily Mandarin
                </span>
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 hidden sm:block">
                  {t.tagline}
                </span>
              </div>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-1.5">
              <Link href="/hsk" className={navLinkClass("/hsk")}>
                <BookOpen className="w-4 h-4 text-[#FF5A5F]" />
                HSK 1–6
              </Link>
              <Link href="/bookmarks" className={navLinkClass("/bookmarks")}>
                <Bookmark className="w-4 h-4 text-[#FF5A5F]" />
                {t.navBookmarks}
              </Link>
              <Link href="/flashcards" className={navLinkClass("/flashcards")}>
                <Layers className="w-4 h-4 text-[#FF5A5F]" />
                Flashcard
              </Link>
              {isAdmin && (
                <Link href="/admin" className={navLinkClass("/admin")}>
                  <ShieldCheck className="w-4 h-4 text-stone-500 dark:text-stone-300" />
                  {t.navAdmin}
                </Link>
              )}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? t.toggleThemeLight : t.toggleThemeDark}
              aria-label={
                theme === "dark" ? t.toggleThemeLight : t.toggleThemeDark
              }
              className="p-2 rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-600 dark:text-amber-300 hover:bg-stone-100 dark:hover:bg-[#30364D] transition-colors cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Desktop User / Login */}
            <div className="hidden md:flex items-center gap-2">
              {loading ? (
                <div className="w-20 h-9 rounded-2xl bg-stone-200 dark:bg-[#262B3D] animate-pulse" />
              ) : user ? (
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-200 bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] px-3 py-1.5 rounded-2xl shadow-xs">
                    {user.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.image}
                        alt={user.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                    ) : (
                      <User className="w-4 h-4 text-stone-500" />
                    )}
                    <span className="max-w-[120px] truncate">
                      {user.name || user.email}
                    </span>
                    {isAdmin && (
                      <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F] rounded-lg">
                        ADMIN
                      </span>
                    )}
                  </div>
                  <button
                    onClick={signOut}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-2xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-sm font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-1 transition-all shadow-sm"
                >
                  <LogIn className="w-4 h-4" />
                  {t.signIn}
                </Link>
              )}
            </div>

            {/* Mobile Right Sidebar Trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
              className="md:hidden p-2 rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Right-Side Sidebar Drawer */}
      <div
        className={`md:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          mobileOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />

        {/* Right Drawer Panel */}
        <aside
          className={`absolute top-0 right-0 bottom-0 w-72 max-w-[82vw] bg-white dark:bg-[#262B3D] border-l-2 border-stone-200 dark:border-[#343B54] shadow-2xl flex flex-col justify-between transition-transform duration-200 ease-out ${
            mobileOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="p-4 space-y-5 overflow-y-auto">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-[#343B54]">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#FF5A5F] text-white flex items-center justify-center font-extrabold text-base hanzi-font">
                  中
                </span>
                <span className="font-extrabold text-stone-900 dark:text-stone-100 text-sm">
                  Daily Mandarin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-xl text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-[#1D2130] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="space-y-1.5">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className={mobileLinkClass("/")}
              >
                <Home className="w-4 h-4" />
                Beranda
              </Link>
              <Link
                href="/hsk"
                onClick={() => setMobileOpen(false)}
                className={mobileLinkClass("/hsk")}
              >
                <BookOpen className="w-4 h-4" />
                Kosakata HSK 1–6
              </Link>
              <Link
                href="/bookmarks"
                onClick={() => setMobileOpen(false)}
                className={mobileLinkClass("/bookmarks")}
              >
                <Bookmark className="w-4 h-4" />
                {t.navBookmarks}
              </Link>
              <Link
                href="/flashcards"
                onClick={() => setMobileOpen(false)}
                className={mobileLinkClass("/flashcards")}
              >
                <Layers className="w-4 h-4" />
                Flashcard
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className={mobileLinkClass("/admin")}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Panel Admin
                </Link>
              )}
            </nav>
          </div>

          {/* Drawer Footer: User / Login Google (above Dark Mode toggle) */}
          <div className="p-4 border-t border-stone-200 dark:border-[#343B54] space-y-2.5">
            {loading ? (
              <div className="h-12 rounded-2xl bg-stone-100 dark:bg-[#1D2130] animate-pulse" />
            ) : user ? (
              <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] flex items-center gap-3">
                {user.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.image}
                    alt={user.name}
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
                    {user.email}
                  </p>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-sm font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 transition-all shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                {t.signIn} dengan Google
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-extrabold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              <span>{theme === "dark" ? "Mode Gelap" : "Mode Terang"}</span>
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-stone-600" />
              )}
            </button>

            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  signOut();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] text-xs font-extrabold hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t.signOut}
              </button>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
