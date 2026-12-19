import { NextRequest, NextResponse } from "next/server";
import { pinyin } from "pinyin-pro";
import fullHskRaw from "@/lib/mandarin/hsk-2-full.json";
import { HSK_DICTIONARY } from "@/lib/mandarin/hsk-dict";
import { buildCharBreakdown } from "@/lib/mandarin/processor";
import type { CharBreakdown, HskLevel } from "@/types/mandarin";

type FullHskMap = Record<string, [number, string]>;
const FULL_HSK_DICT = fullHskRaw as unknown as FullHskMap;

export interface HskWordItem {
  hanzi: string;
  pinyin: string;
  pinyinPlain: string;
  meaning_id: string;
  meaning_en: string;
  hsk_level: HskLevel;
}

// Build & cache indexed list once in memory on the server
let cachedWords: HskWordItem[] | null = null;
let cachedCounts: Record<HskLevel, number> | null = null;

function getHskCatalog() {
  if (cachedWords && cachedCounts) {
    return { words: cachedWords, counts: cachedCounts };
  }

  const seen = new Map<string, HskWordItem>();
  const counts: Record<HskLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  // First load all 4,991 official HSK 2.0 words
  for (const [hanzi, [lvl, enMeaning]] of Object.entries(FULL_HSK_DICT)) {
    if (lvl < 1 || lvl > 6) continue;
    const hskLevel = lvl as HskLevel;
    const local = HSK_DICTIONARY[hanzi];
    const py = pinyin(hanzi, { toneType: "symbol" });
    const pyPlain = pinyin(hanzi, { toneType: "none" }).replace(/\s+/g, "").toLowerCase();

    seen.set(hanzi, {
      hanzi,
      pinyin: py,
      pinyinPlain: pyPlain,
      meaning_id: local?.id || enMeaning || "-",
      meaning_en: local?.en || enMeaning || "",
      hsk_level: local?.hsk ?? hskLevel,
    });
  }

  // Ensure any curated Indonesian HSK entries not in full JSON are included too
  for (const [hanzi, entry] of Object.entries(HSK_DICTIONARY)) {
    if (seen.has(hanzi)) continue;
    const py = pinyin(hanzi, { toneType: "symbol" });
    const pyPlain = pinyin(hanzi, { toneType: "none" }).replace(/\s+/g, "").toLowerCase();
    seen.set(hanzi, {
      hanzi,
      pinyin: py,
      pinyinPlain: pyPlain,
      meaning_id: entry.id,
      meaning_en: entry.en,
      hsk_level: entry.hsk,
    });
  }

  const list = Array.from(seen.values()).sort((a, b) => {
    if (a.hsk_level !== b.hsk_level) return a.hsk_level - b.hsk_level;
    return a.pinyinPlain.localeCompare(b.pinyinPlain);
  });

  for (const w of list) {
    counts[w.hsk_level]++;
  }

  cachedWords = list;
  cachedCounts = counts;
  return { words: list, counts };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const levelParam = searchParams.get("level") || "1";
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const random = searchParams.get("random") === "true";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.min(80, Math.max(10, Number(searchParams.get("limit")) || 40));

  const { words, counts } = getHskCatalog();

  const levelNum = levelParam === "all" ? null : Number(levelParam);
  let filtered = words.filter((w) => {
    if (levelNum && levelNum >= 1 && levelNum <= 6 && w.hsk_level !== levelNum) {
      return false;
    }
    if (q) {
      return (
        w.hanzi.includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.pinyinPlain.includes(q.replace(/\s+/g, "")) ||
        w.meaning_id.toLowerCase().includes(q) ||
        w.meaning_en.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (random) {
    filtered = [...filtered];
    for (let i = filtered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
    }
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * limit, safePage * limit);

  // Attach character breakdown only for the current page (fast!)
  const items: Array<HskWordItem & { chars: CharBreakdown[] }> = slice.map(
    (w) => ({
      ...w,
      chars: buildCharBreakdown(w.hanzi),
    })
  );

  return NextResponse.json({
    items,
    total,
    page: safePage,
    totalPages,
    counts,
  });
}
