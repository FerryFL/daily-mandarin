export type HskVersion = "2.0" | "3.0";
export type HskLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type DisplayLang = "id" | "en";
export type VideoSourceType = "youtube" | "upload";
export type UserRole = "user" | "admin";

export const HSK_LEVELS_BY_VERSION: Record<HskVersion, HskLevel[]> = {
  "2.0": [1, 2, 3, 4, 5, 6],
  "3.0": [1, 2, 3, 4, 5, 6, 7],
};

export function formatHskLevelLabel(level: HskLevel): string {
  return level === 7 ? "HSK 7–9" : `HSK ${level}`;
}

export function formatHskRangeLabel(
  level: HskLevel,
  maxLevel?: HskLevel | null
): string {
  if (maxLevel && maxLevel > level) {
    const endLabel = maxLevel === 7 ? "9" : String(maxLevel);
    return `HSK ${level}–${endLabel}`;
  }
  return formatHskLevelLabel(level);
}

export interface CharBreakdown {
  char: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string;
  hsk_level: HskLevel | null;
}

export interface CaptionToken {
  text: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string;
  hsk_level: HskLevel | null;
  is_punctuation?: boolean;
  chars?: CharBreakdown[];
}

export interface MandarinProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  role: UserRole;
  preferred_lang: DisplayLang;
  created_at: string;
  updated_at: string;
}

export interface MandarinVideo {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  source_type: VideoSourceType;
  video_url: string;
  youtube_id: string | null;
  thumbnail_url: string | null;
  hsk_level: HskLevel;
  hsk_level_max?: HskLevel | null;
  category: string;
  series?: string | null;
  duration_seconds: number | null;
  clip_start_seconds?: number | null;
  clip_end_seconds?: number | null;
  is_published: boolean;
  is_demo?: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MandarinSection {
  id: string;
  video_id: string;
  section_order: number;
  title: string;
  start_time: number;
  end_time: number;
  created_at?: string;
}

export interface MandarinCaption {
  id: string;
  video_id: string;
  section_id: string | null;
  line_order: number;
  start_time: number;
  end_time: number;
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string | null;
  tokens: CaptionToken[];
  created_at?: string;
}

export interface MandarinWordBookmark {
  id: string;
  user_id: string;
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string | null;
  hsk_level: HskLevel | null;
  chars: CharBreakdown[];
  context_sentence: string | null;
  context_pinyin: string | null;
  context_meaning_id: string | null;
  context_meaning_en: string | null;
  video_id: string | null;
  video_title: string | null;
  timestamp_seconds: number | null;
  review_count?: number;
  ease_level?: number;
  next_review_at?: string | null;
  last_reviewed_at?: string | null;
  created_at: string;
}

export interface MandarinVideoBookmark {
  id: string;
  user_id: string;
  video_id: string;
  created_at: string;
  video?: MandarinVideo;
}

export type VideoRequestStatus = "pending" | "approved" | "rejected";

export interface MandarinVideoRequest {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  youtube_url: string;
  youtube_id: string | null;
  title: string;
  category: string;
  series?: string | null;
  notes: string | null;
  status: VideoRequestStatus;
  created_video_id: string | null;
  created_at: string;
  updated_at: string;
}

export const HSK_COLORS: Record<
  HskLevel,
  { bg: string; text: string; border: string; badge: string; label: string }
> = {
  1: {
    bg: "bg-stone-100 dark:bg-[#1D2130]",
    text: "text-stone-700 dark:text-stone-200",
    border: "border-stone-300 dark:border-stone-600",
    badge: "bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 border-stone-300 dark:border-[#3A415A]",
    label: "HSK 1",
  },
  2: {
    bg: "bg-stone-200/70 dark:bg-[#2A3045]",
    text: "text-stone-800 dark:text-stone-100",
    border: "border-stone-400 dark:border-stone-500",
    badge: "bg-stone-200/80 dark:bg-[#2A3045] text-stone-800 dark:text-stone-100 border-stone-300 dark:border-[#464F6E]",
    label: "HSK 2",
  },
  3: {
    bg: "bg-rose-50 dark:bg-rose-950/30",
    text: "text-rose-700 dark:text-rose-300",
    border: "border-rose-300 dark:border-rose-800",
    badge: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900",
    label: "HSK 3",
  },
  4: {
    bg: "bg-rose-100/80 dark:bg-rose-950/50",
    text: "text-rose-800 dark:text-rose-200",
    border: "border-rose-400 dark:border-rose-700",
    badge: "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800",
    label: "HSK 4",
  },
  5: {
    bg: "bg-rose-200/70 dark:bg-rose-900/50",
    text: "text-rose-900 dark:text-rose-100",
    border: "border-[#FF5A5F]",
    badge: "bg-[#FF5A5F]/90 text-white border-rose-700",
    label: "HSK 5",
  },
  6: {
    bg: "bg-[#FF5A5F]",
    text: "text-white",
    border: "border-rose-700",
    badge: "bg-rose-700 text-white border-rose-900",
    label: "HSK 6",
  },
  7: {
    bg: "bg-purple-700",
    text: "text-white",
    border: "border-purple-900",
    badge: "bg-purple-700 dark:bg-purple-800 text-white border-purple-900 dark:border-purple-600",
    label: "HSK 7–9",
  },
};
