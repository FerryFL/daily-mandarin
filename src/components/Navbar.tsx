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
  Menu,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Sun,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { StreakMenu } from "@/components/StreakMenu";

export function Navbar() {
  const pathname = usePathname();
  const { user, isAdmin, loading, signOut } = useAuth();
  const { theme, toggleTheme, t } = usePreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);
  const mobileAccountRef = useRef<HTMLDivElement | null>(null);

  const isWatchPage = pathname.startsWith("/watch/");

  // Close drawer & mobile account popover automatically on route change
  useEffect(() => {
    setDrawerOpen(false);
    setMobileAccountOpen(false);
  }, [pathname]);

  // Close mobile account popover on outside click
  useEffect(() => {
    if (!mobileAccountOpen) return;
    const onClick = (e: MouseEvent) => {
      if (
        mobileAccountRef.current &&
        !mobileAccountRef.current.contains(e.target as Node)
      ) {
        setMobileAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [mobileAccountOpen]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const isRouteActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const drawerLinkClass = (href: string) => {
    const active = isRouteActive(href);
    return `flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-extrabold transition-all ${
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
      <header className="sticky top-0 z-40 bg-[#F8F7F5]/90 dark:bg-[#1E2230]/92 backdrop-blur-md border-b-2 border-stone-200 dark:border-[#343B54]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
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

          {/* Right Controls: Streak, Freeze & Gems (outside hamburger) + Desktop-only Hamburger */}
          <div className="flex items-center gap-2">
            {/* Streak, Freeze & Gems (only shown when logged in, always outside hamburger) */}
            <StreakMenu />

            {/* Mobile-only Sign In button when logged out (since mobile has no hamburger) */}
            {!loading && !user && (
              <Link
                href="/login"
                className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-sm"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t.signIn}
              </Link>
            )}

            {/* Mobile-only User Avatar Popover (for Logout, Dark Mode, Toko, Admin without hamburger) */}
            {!loading && user && (
              <div ref={mobileAccountRef} className="md:hidden relative">
                <button
                  type="button"
                  onClick={() => setMobileAccountOpen((v) => !v)}
                  aria-label="Menu akun"
                  aria-expanded={mobileAccountOpen}
                  className="w-9 h-9 rounded-full overflow-hidden border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] flex items-center justify-center cursor-pointer"
                >
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.image}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-stone-600 dark:text-stone-300" />
                  )}
                </button>

                {mobileAccountOpen && (
                  <div className="absolute right-0 mt-2.5 w-60 rounded-3xl bg-white dark:bg-[#23283A] border border-stone-200 dark:border-[#343B54] shadow-2xl p-3 z-50 space-y-2">
                    <div className="px-2.5 py-2 rounded-2xl bg-stone-50 dark:bg-[#1B1F2E]">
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

                    <Link
                      href="/shop"
                      onClick={() => setMobileAccountOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-extrabold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1B1F2E]"
                    >
                      <ShoppingBag className="w-4 h-4 text-sky-500" />
                      Toko Gems
                    </Link>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileAccountOpen(false)}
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
                        setMobileAccountOpen(false);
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

            {/* Desktop-only Hamburger Trigger */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu"
              aria-expanded={drawerOpen}
              className="hidden md:inline-flex p-2.5 rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 hover:text-[#FF5A5F] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Over Hamburger Drawer (Desktop & Mobile) */}
      <div
        className={`fixed inset-0 z-50 transition-opacity duration-200 ${
          drawerOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        />

        {/* Right Drawer Panel */}
        <aside
          className={`absolute top-0 right-0 bottom-0 w-80 max-w-[85vw] bg-white dark:bg-[#262B3D] border-l-2 border-stone-200 dark:border-[#343B54] shadow-2xl flex flex-col justify-between transition-transform duration-200 ease-out ${
            drawerOpen ? "translate-x-0" : "translate-x-full"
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
                onClick={() => setDrawerOpen(false)}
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
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/")}
              >
                <Home className="w-4 h-4" />
                Beranda
              </Link>
              <Link
                href="/hsk"
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/hsk")}
              >
                <BookOpen className="w-4 h-4" />
                Kosakata HSK 1–6
              </Link>
              <Link
                href="/practice"
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/practice")}
              >
                <Gamepad2 className="w-4 h-4" />
                Latihan
              </Link>
              <Link
                href="/flashcards"
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/flashcards")}
              >
                <Layers className="w-4 h-4" />
                Flashcard
              </Link>
              <Link
                href="/bookmarks"
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/bookmarks")}
              >
                <Bookmark className="w-4 h-4" />
                {t.navBookmarks}
              </Link>
              <Link
                href="/shop"
                onClick={() => setDrawerOpen(false)}
                className={drawerLinkClass("/shop")}
              >
                <ShoppingBag className="w-4 h-4" />
                Toko Gems
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setDrawerOpen(false)}
                  className={drawerLinkClass("/admin")}
                >
                  <ShieldCheck className="w-4 h-4" />
                  Panel Admin
                </Link>
              )}
            </nav>
          </div>

          {/* Drawer Footer: User Profile / Login + Dark Mode + Sign Out */}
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
                onClick={() => setDrawerOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-sm font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 transition-all shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                {t.signIn} dengan Google
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-extrabold text-stone-700 dark:text-stone-200 cursor-pointer hover:border-[#FF5A5F]/50 transition-colors"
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
                  setDrawerOpen(false);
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

      {/* Mobile Full-Width Bottom Navigation Bar (hidden on desktop and on /watch/* detail page) */}
      {!isWatchPage && (
        <nav
          aria-label="Navigasi utama mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#23283A]/95 backdrop-blur-md border-t-2 border-stone-200 dark:border-[#343B54] shadow-[0_-6px_24px_rgba(0,0,0,0.08)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="px-2 py-2 grid grid-cols-5 gap-1">
            {mobileDockItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl transition-all ${
                    active
                      ? "bg-[#FF5A5F] text-white shadow-sm"
                      : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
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
