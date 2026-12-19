"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { DisplayLang } from "@/types/mandarin";
import { getTranslations } from "@/lib/i18n";

export type ThemeMode = "light" | "dark";

interface PreferencesContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  lang: DisplayLang;
  t: ReturnType<typeof getTranslations>;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  lang: "id",
  t: getTranslations("id"),
});

const THEME_STORAGE_KEY = "daily-mandarin-theme";

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState<ThemeMode>("dark");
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

  const t = getTranslations(lang);

  return (
    <PreferencesContext.Provider value={{ theme, toggleTheme, lang, t }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
