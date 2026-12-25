"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  HSK_LEVELS_BY_VERSION,
  type DisplayLang,
  type HskLevel,
  type HskVersion,
} from "@/types/mandarin";
import { getTranslations } from "@/lib/i18n";

export type ThemeMode = "light" | "dark";

interface PreferencesContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  lang: DisplayLang;
  setLang: (lang: DisplayLang) => void;
  toggleLang: () => void;
  hskVersion: HskVersion;
  setHskVersion: (version: HskVersion) => void;
  hskLevels: HskLevel[];
  t: ReturnType<typeof getTranslations>;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  lang: "id",
  setLang: () => {},
  toggleLang: () => {},
  hskVersion: "3.0",
  setHskVersion: () => {},
  hskLevels: HSK_LEVELS_BY_VERSION["3.0"],
  t: getTranslations("id"),
});

const THEME_STORAGE_KEY = "daily-mandarin-theme";
const HSK_VERSION_STORAGE_KEY = "daily-mandarin-hsk-version";
const LANG_STORAGE_KEY = "daily-mandarin-lang";

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [hskVersion, setHskVersionState] = useState<HskVersion>("3.0");
  const lang: DisplayLang = "id";

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      } else {
        document.documentElement.classList.add("dark");
      }

      const savedHsk = localStorage.getItem(HSK_VERSION_STORAGE_KEY);
      if (savedHsk === "2.0" || savedHsk === "3.0") {
        setHskVersionState(savedHsk);
      }

      localStorage.removeItem(LANG_STORAGE_KEY);
      document.documentElement.lang = "id";
    } catch {
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setLang = useCallback(() => {
    // App uses full Indonesian
  }, []);

  const toggleLang = useCallback(() => {
    // App uses full Indonesian
  }, []);

  const setHskVersion = useCallback((version: HskVersion) => {
    setHskVersionState(version);
    try {
      localStorage.setItem(HSK_VERSION_STORAGE_KEY, version);
    } catch {
      // ignore
    }
  }, []);

  const hskLevels = HSK_LEVELS_BY_VERSION[hskVersion];
  const t = getTranslations(lang);

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        toggleTheme,
        lang,
        setLang,
        toggleLang,
        hskVersion,
        setHskVersion,
        hskLevels,
        t,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
