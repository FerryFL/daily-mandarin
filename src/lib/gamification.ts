import { dbQuery } from "@/lib/db";

export type ActivityType = "flashcard" | "video" | "fill_blank" | "bookmark";
export type LogActivityType = ActivityType | "freeze";
export type StreakStatus =
  | "active_today"
  | "pending_today"
  | "frozen"
  | "inactive";

export const STREAK_FREEZE_COST = 120;
export const MAX_STREAK_FREEZES = 2;
export const DEFAULT_TIMEZONE = "Asia/Jakarta";

export const DAILY_GEM_REWARDS: Record<ActivityType, number> = {
  flashcard: 10,
  video: 10,
  fill_blank: 15,
  bookmark: 5,
};

export const STREAK_MILESTONES: Record<number, number> = {
  7: 50,
  14: 100,
  30: 250,
  60: 500,
  100: 1000,
};

export interface RecentDayItem {
  date: string; // YYYY-MM-DD
  label: string; // Sen, Sel, Rab, ...
  state: "active" | "freeze" | "missed" | "today_pending";
}

export interface GamificationSummary {
  current_streak: number;
  longest_streak: number;
  gems: number;
  streak_freezes: number;
  max_freezes: number;
  freeze_cost: number;
  status: StreakStatus;
  last_activity_date: string | null;
  today: string;
  timezone: string;
  freeze_used_count: number;
  freeze_gems_spent: number;
  recent_days: RecentDayItem[];
  today_activities: ActivityType[];
}

export interface ActivityDelta {
  streakIncremented: boolean;
  gemsEarned: number;
  milestoneBonus: number;
  freezeUsedCount: number;
  freezeGemsSpent: number;
}

interface GamificationRow {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | Date | null;
  gems: number;
  streak_freezes: number;
  timezone: string;
}

interface ActivityLogRow {
  activity_date: string | Date;
  activity_type: LogActivityType;
  gems_earned: number;
}

const DAY_LABELS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function sanitizeTimezone(tz?: string | null): string {
  if (!tz || typeof tz !== "string" || tz.length > 64) return DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function getLocalDateString(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const safeTz = sanitizeTimezone(timeZone);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function normalizeDateField(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (typeof val === "string") {
    return val.slice(0, 10);
  }
  // pg returns `date` columns as Date at local midnight; format safely
  const y = val.getFullYear();
  const m = String(val.getMonth() + 1).padStart(2, "0");
  const d = String(val.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffDays(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function addDays(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getDayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return DAY_LABELS_ID[dt.getUTCDay()];
}

async function ensureGamificationRow(
  userId: string,
  preferredTimezone?: string | null
): Promise<GamificationRow> {
  const tz = sanitizeTimezone(preferredTimezone);
  const rows = await dbQuery<GamificationRow>(
    `insert into public.mandarin_user_gamification (user_id, timezone)
     values ($1, $2)
     on conflict (user_id) do update
       set timezone = case when $3::text is not null then $2 else public.mandarin_user_gamification.timezone end
     returning user_id, current_streak, longest_streak, last_activity_date::text as last_activity_date, gems, streak_freezes, timezone`,
    [userId, tz, preferredTimezone ? tz : null]
  );
  return rows[0];
}

/**
 * Evaluates whether the user's streak has expired (>= 1 full missed day after 00:00 local time, i.e. gap >= 2)
 * and automatically consumes Streak Freeze(s) (or auto-buys with Gems at STREAK_FREEZE_COST each) if affordable,
 * or resets the streak to 0.
 */
async function evaluateStreakState(
  row: GamificationRow,
  today: string
): Promise<{
  row: GamificationRow;
  freezeUsedCount: number;
  freezeGemsSpent: number;
}> {
  const lastDate = normalizeDateField(row.last_activity_date);
  if (!lastDate || row.current_streak <= 0) {
    return { row, freezeUsedCount: 0, freezeGemsSpent: 0 };
  }

  const gap = diffDays(lastDate, today);
  // gap <= 0: active today
  // gap === 1: active yesterday (pending today until 23:59 local time)
  if (gap <= 1) {
    return { row, freezeUsedCount: 0, freezeGemsSpent: 0 };
  }

  // gap >= 2: missed (gap - 1) full day(s) -> requires 1 Streak Freeze per missed day
  const freezesNeeded = gap - 1;
  const inventoryToUse = Math.min(row.streak_freezes, freezesNeeded);
  const missingFreezes = freezesNeeded - inventoryToUse;
  const gemsNeeded = missingFreezes * STREAK_FREEZE_COST;

  if (row.gems >= gemsNeeded) {
    const remainingFreezes = row.streak_freezes - inventoryToUse;
    const yesterday = addDays(today, -1);

    // Atomic update first to prevent concurrent double-deduction
    const updated = await dbQuery<GamificationRow>(
      `update public.mandarin_user_gamification
       set streak_freezes = $1,
           gems = gems - $2,
           last_activity_date = $3::date
       where user_id = $4
         and last_activity_date = $5::date
         and gems >= $2
       returning user_id, current_streak, longest_streak, last_activity_date::text as last_activity_date, gems, streak_freezes, timezone`,
      [remainingFreezes, gemsNeeded, yesterday, row.user_id, lastDate]
    );

    if (updated.length > 0) {
      // Log freeze days so the 7-day calendar shows ❄️ clearly
      for (let i = freezesNeeded; i >= 1; i--) {
        const freezeDate = addDays(today, -i);
        const autoBought = i <= missingFreezes;
        await dbQuery(
          `insert into public.mandarin_activity_logs (user_id, activity_date, activity_type, gems_earned, meta)
           values ($1, $2::date, 'freeze', 0, $3::jsonb)`,
          [
            row.user_id,
            freezeDate,
            JSON.stringify({
              auto: true,
              auto_bought: autoBought,
              gems_spent: autoBought ? STREAK_FREEZE_COST : 0,
            }),
          ]
        );
      }

      return {
        row: updated[0],
        freezeUsedCount: freezesNeeded,
        freezeGemsSpent: gemsNeeded,
      };
    }

    // Another concurrent request already updated this row; re-read fresh row
    const fresh = await ensureGamificationRow(row.user_id, row.timezone);
    return { row: fresh, freezeUsedCount: 0, freezeGemsSpent: 0 };
  }

  // Not enough streak freezes or gems -> reset streak to 0
  const reset = await dbQuery<GamificationRow>(
    `update public.mandarin_user_gamification
     set current_streak = 0
     where user_id = $1
     returning user_id, current_streak, longest_streak, last_activity_date::text as last_activity_date, gems, streak_freezes, timezone`,
    [row.user_id]
  );
  return { row: reset[0], freezeUsedCount: 0, freezeGemsSpent: 0 };
}

function computeStatus(row: GamificationRow, today: string): StreakStatus {
  const lastDate = normalizeDateField(row.last_activity_date);
  if (!lastDate || row.current_streak <= 0) return "inactive";

  const gap = diffDays(lastDate, today);
  if (gap <= 0) return "active_today";
  if (gap === 1) return "pending_today";
  return "inactive";
}

async function buildSummary(
  row: GamificationRow,
  today: string,
  freezeUsedCount: number,
  freezeGemsSpent: number
): Promise<GamificationSummary> {
  const startDate = addDays(today, -6);

  const logs = await dbQuery<ActivityLogRow>(
    `select activity_date::text as activity_date, activity_type, gems_earned
     from public.mandarin_activity_logs
     where user_id = $1 and activity_date >= $2::date
     order by activity_date asc`,
    [row.user_id, startDate]
  );

  const dayMap = new Map<string, Set<LogActivityType>>();
  for (const log of logs) {
    const d = normalizeDateField(log.activity_date);
    if (!d) continue;
    if (!dayMap.has(d)) dayMap.set(d, new Set());
    dayMap.get(d)!.add(log.activity_type);
  }

  const recent_days: RecentDayItem[] = [];
  for (let i = -6; i <= 0; i++) {
    const d = addDays(today, i);
    const types = dayMap.get(d);
    const hasRealActivity =
      types != null &&
      Array.from(types).some((t) => t !== "freeze");
    const hasFreeze = types != null && types.has("freeze");

    let state: RecentDayItem["state"] = "missed";
    if (hasRealActivity) {
      state = "active";
    } else if (hasFreeze) {
      state = "freeze";
    } else if (d === today) {
      state = "today_pending";
    }

    recent_days.push({
      date: d,
      label: getDayLabel(d),
      state,
    });
  }

  const todaySet = dayMap.get(today) ?? new Set<LogActivityType>();
  const today_activities = Array.from(todaySet).filter(
    (t): t is ActivityType => t !== "freeze"
  );

  let status = computeStatus(row, today);
  const yesterday = addDays(today, -1);
  const yesterdayItem = recent_days.find((d) => d.date === yesterday);
  if (status === "pending_today" && yesterdayItem?.state === "freeze") {
    status = "frozen";
  }

  return {
    current_streak: Number(row.current_streak) || 0,
    longest_streak: Number(row.longest_streak) || 0,
    gems: Number(row.gems) || 0,
    streak_freezes: Number(row.streak_freezes) || 0,
    max_freezes: MAX_STREAK_FREEZES,
    freeze_cost: STREAK_FREEZE_COST,
    status,
    last_activity_date: normalizeDateField(row.last_activity_date),
    today,
    timezone: row.timezone || DEFAULT_TIMEZONE,
    freeze_used_count: freezeUsedCount,
    freeze_gems_spent: freezeGemsSpent,
    recent_days,
    today_activities,
  };
}

export async function getGamificationSummary(
  userId: string,
  preferredTimezone?: string | null
): Promise<GamificationSummary> {
  const initial = await ensureGamificationRow(userId, preferredTimezone);
  const today = getLocalDateString(new Date(), initial.timezone);
  const { row, freezeUsedCount, freezeGemsSpent } = await evaluateStreakState(
    initial,
    today
  );
  return buildSummary(row, today, freezeUsedCount, freezeGemsSpent);
}

export async function recordUserActivity(
  userId: string,
  activityType: ActivityType,
  meta: Record<string, unknown> = {},
  preferredTimezone?: string | null,
  overrideBaseGems?: number
): Promise<{ summary: GamificationSummary; delta: ActivityDelta }> {
  const initial = await ensureGamificationRow(userId, preferredTimezone);
  const today = getLocalDateString(new Date(), initial.timezone);
  const { row: synced, freezeUsedCount, freezeGemsSpent } =
    await evaluateStreakState(initial, today);

  // Check if user already did a real learning activity today
  const existingTodayLogs = await dbQuery<{
    activity_type: LogActivityType;
    gems_earned: number;
  }>(
    `select activity_type, gems_earned
     from public.mandarin_activity_logs
     where user_id = $1 and activity_date = $2::date`,
    [userId, today]
  );

  const alreadyActiveToday = existingTodayLogs.some(
    (l) => l.activity_type !== "freeze"
  );
  const alreadyEarnedGemsForTypeToday = existingTodayLogs.some(
    (l) => l.activity_type === activityType && Number(l.gems_earned) > 0
  );

  let nextStreak = Number(synced.current_streak) || 0;
  let streakIncremented = false;

  if (!alreadyActiveToday) {
    nextStreak = nextStreak + 1;
    streakIncremented = true;
  }

  const nextLongest = Math.max(Number(synced.longest_streak) || 0, nextStreak);

  // Daily gem reward (or custom stage reward when overrideBaseGems is provided)
  const baseGems =
    typeof overrideBaseGems === "number"
      ? Math.max(0, Math.floor(overrideBaseGems))
      : alreadyEarnedGemsForTypeToday
      ? 0
      : DAILY_GEM_REWARDS[activityType];

  // Streak milestone bonus (only when streak actually increments today)
  const milestoneBonus =
    streakIncremented && STREAK_MILESTONES[nextStreak]
      ? STREAK_MILESTONES[nextStreak]
      : 0;

  const totalGemsEarned = baseGems + milestoneBonus;

  // Insert activity log
  await dbQuery(
    `insert into public.mandarin_activity_logs (user_id, activity_date, activity_type, gems_earned, meta)
     values ($1, $2::date, $3, $4, $5::jsonb)`,
    [userId, today, activityType, totalGemsEarned, JSON.stringify(meta)]
  );

  // Update user gamification state
  const updatedRows = await dbQuery<GamificationRow>(
    `update public.mandarin_user_gamification
     set current_streak = $1,
         longest_streak = $2,
         last_activity_date = $3::date,
         gems = gems + $4
     where user_id = $5
     returning user_id, current_streak, longest_streak, last_activity_date::text as last_activity_date, gems, streak_freezes, timezone`,
    [nextStreak, nextLongest, today, totalGemsEarned, userId]
  );

  const summary = await buildSummary(
    updatedRows[0],
    today,
    freezeUsedCount,
    freezeGemsSpent
  );

  return {
    summary,
    delta: {
      streakIncremented,
      gemsEarned: baseGems,
      milestoneBonus,
      freezeUsedCount,
      freezeGemsSpent,
    },
  };
}

export async function buyStreakFreeze(
  userId: string,
  preferredTimezone?: string | null
): Promise<
  | { ok: true; summary: GamificationSummary }
  | { ok: false; error: string; status: number }
> {
  const initial = await ensureGamificationRow(userId, preferredTimezone);
  const today = getLocalDateString(new Date(), initial.timezone);
  const { row: synced, freezeUsedCount, freezeGemsSpent } =
    await evaluateStreakState(initial, today);

  if (synced.streak_freezes >= MAX_STREAK_FREEZES) {
    return {
      ok: false,
      error: `Kamu sudah punya maksimal ${MAX_STREAK_FREEZES} Streak Freeze.`,
      status: 400,
    };
  }

  if (synced.gems < STREAK_FREEZE_COST) {
    return {
      ok: false,
      error: `Gems tidak cukup. Butuh ${STREAK_FREEZE_COST} gems (kamu punya ${synced.gems}).`,
      status: 400,
    };
  }

  // Atomic deduction to prevent race conditions
  const updated = await dbQuery<GamificationRow>(
    `update public.mandarin_user_gamification
     set gems = gems - $1,
         streak_freezes = streak_freezes + 1
     where user_id = $2
       and gems >= $1
       and streak_freezes < $3
     returning user_id, current_streak, longest_streak, last_activity_date::text as last_activity_date, gems, streak_freezes, timezone`,
    [STREAK_FREEZE_COST, userId, MAX_STREAK_FREEZES]
  );

  if (updated.length === 0) {
    return {
      ok: false,
      error: "Gagal membeli Streak Freeze. Coba lagi.",
      status: 409,
    };
  }

  const summary = await buildSummary(
    updated[0],
    today,
    freezeUsedCount,
    freezeGemsSpent
  );
  return { ok: true, summary };
}
