"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import type {
  ActivityDelta,
  ActivityType,
  GamificationSummary,
} from "@/lib/gamification";

interface GamificationContextValue {
  data: GamificationSummary | null;
  loading: boolean;
  buyingFreeze: boolean;
  refresh: () => Promise<void>;
  recordActivity: (
    type: ActivityType,
    meta?: Record<string, unknown>
  ) => Promise<ActivityDelta | null>;
  buyFreeze: () => Promise<boolean>;
}

const GamificationContext = createContext<GamificationContextValue>({
  data: null,
  loading: false,
  buyingFreeze: false,
  refresh: async () => {},
  recordActivity: async () => null,
  buyFreeze: async () => false,
});

function getClientTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
  } catch {
    return "Asia/Jakarta";
  }
}

export function GamificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<GamificationSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [buyingFreeze, setBuyingFreeze] = useState(false);
  const freezeNotifiedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setData(null);
      return;
    }

    setLoading(true);
    try {
      const tz = encodeURIComponent(getClientTimezone());
      const res = await fetch(`/api/gamification?tz=${tz}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.data) {
        const summary = json.data as GamificationSummary;
        setData(summary);
        if (summary.freeze_used_count > 0 && !freezeNotifiedRef.current) {
          freezeNotifiedRef.current = true;
          if (summary.freeze_gems_spent > 0) {
            toast.info(
              `❄️ Streak Freeze otomatis aktif (-${summary.freeze_gems_spent} Gems)! Streak ${summary.current_streak} tetap aman.`
            );
          } else {
            toast.info(
              `❄️ ${summary.freeze_used_count} Streak Freeze terpakai otomatis! Streak ${summary.current_streak} tetap aman.`
            );
          }
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setData(null);
      freezeNotifiedRef.current = false;
      return;
    }
    refresh();
  }, [user, authLoading, refresh]);

  const recordActivity = useCallback(
    async (
      type: ActivityType,
      meta: Record<string, unknown> = {}
    ): Promise<ActivityDelta | null> => {
      if (!user) return null;
      try {
        const res = await fetch("/api/gamification/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            meta,
            timezone: getClientTimezone(),
          }),
        });
        if (!res.ok) return null;
        const json = await res.json();
        const summary = json.data as GamificationSummary | undefined;
        const delta = json.delta as ActivityDelta | undefined;

        if (summary) {
          setData(summary);
        }

        if (summary && delta) {
          const totalGems = delta.gemsEarned + delta.milestoneBonus;
          if (delta.streakIncremented && totalGems > 0) {
            toast.success(
              `🔥 Streak ${summary.current_streak} hari! (+${totalGems} Gems 💎)`
            );
          } else if (delta.streakIncremented) {
            toast.success(`🔥 Streak naik jadi ${summary.current_streak} hari!`);
          } else if (totalGems > 0) {
            toast.success(`💎 +${totalGems} Gems didapat!`);
          }

          if (delta.milestoneBonus > 0) {
            toast.info(
              `🎉 Bonus Milestone Streak ${summary.current_streak} hari: +${delta.milestoneBonus} Gems!`
            );
          }
        }

        return delta ?? null;
      } catch {
        return null;
      }
    },
    [user, toast]
  );

  const buyFreeze = useCallback(async (): Promise<boolean> => {
    if (!user || buyingFreeze) return false;
    setBuyingFreeze(true);
    try {
      const res = await fetch("/api/gamification/freeze/buy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: getClientTimezone() }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membeli Streak Freeze.");
        return false;
      }
      if (json.data) {
        setData(json.data as GamificationSummary);
      }
      toast.success("❄️ Streak Freeze berhasil dibeli! Streak kamu terlindungi.");
      return true;
    } catch {
      toast.error("Gagal menghubungi server.");
      return false;
    } finally {
      setBuyingFreeze(false);
    }
  }, [user, buyingFreeze, toast]);

  return (
    <GamificationContext.Provider
      value={{
        data,
        loading,
        buyingFreeze,
        refresh,
        recordActivity,
        buyFreeze,
      }}
    >
      {children}
    </GamificationContext.Provider>
  );
}

export function useGamification() {
  return useContext(GamificationContext);
}
