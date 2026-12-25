import { NextRequest, NextResponse } from "next/server";
import { pinyin } from "pinyin-pro";
import { HSK_DICTIONARY } from "@/lib/mandarin/hsk-dict";
import { buildCharBreakdown, FULL_HSK_DICT } from "@/lib/mandarin/processor";
import type { CharBreakdown, HskLevel, HskVersion } from "@/types/mandarin";

export interface HskWordItem {
  hanzi: string;
  pinyin: string;
  pinyinPlain: string;
  meaning_id: string;
  meaning_en: string;
  hsk_level: HskLevel;
}

interface CatalogCache {
  words: HskWordItem[];
  counts: Record<HskLevel, number>;
}

// Build & cache indexed lists once in memory per HSK version on the server
const catalogCache: Partial<Record<HskVersion, CatalogCache>> = {};

function getHskCatalog(version: HskVersion): CatalogCache {
  const existing = catalogCache[version];
  if (existing) return existing;

  const seen = new Map<string, HskWordItem>();
  const counts: Record<HskLevel, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
  };
  const maxLvl = version === "3.0" ? 7 : 6;

  for (const [hanzi, [lvl2, lvl3, enMeaning]] of Object.entries(FULL_HSK_DICT)) {
    const rawLvl = version === "3.0" ? lvl3 : lvl2;
    if (rawLvl < 1 || rawLvl > maxLvl) continue;
    const hskLevel = rawLvl as HskLevel;
    const local = HSK_DICTIONARY[hanzi];
    const py = pinyin(hanzi, { toneType: "symbol" });
    const pyPlain = pinyin(hanzi, { toneType: "none" })
      .replace(/\s+/g, "")
      .toLowerCase();

    seen.set(hanzi, {
      hanzi,
      pinyin: py,
      pinyinPlain: pyPlain,
      meaning_id: local?.id || enMeaning || "-",
      meaning_en: local?.en || enMeaning || "",
      hsk_level: version === "2.0" ? (local?.hsk ?? hskLevel) : hskLevel,
    });
  }

  // Ensure curated Indonesian HSK 2.0 entries not in full JSON are included in 2.0 mode
  if (version === "2.0") {
    for (const [hanzi, entry] of Object.entries(HSK_DICTIONARY)) {
      if (seen.has(hanzi)) continue;
      const py = pinyin(hanzi, { toneType: "symbol" });
      const pyPlain = pinyin(hanzi, { toneType: "none" })
        .replace(/\s+/g, "")
        .toLowerCase();
      seen.set(hanzi, {
        hanzi,
        pinyin: py,
        pinyinPlain: pyPlain,
        meaning_id: entry.id,
        meaning_en: entry.en,
        hsk_level: entry.hsk,
      });
    }
  }

  const list = Array.from(seen.values()).sort((a, b) => {
    if (a.hsk_level !== b.hsk_level) return a.hsk_level - b.hsk_level;
    return a.pinyinPlain.localeCompare(b.pinyinPlain);
  });

  for (const w of list) {
    counts[w.hsk_level]++;
  }

  const built: CatalogCache = { words: list, counts };
  catalogCache[version] = built;
  return built;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawVersion = searchParams.get("version");
  const version: HskVersion = rawVersion === "2.0" ? "2.0" : "3.0";
  const maxLvl = version === "3.0" ? 7 : 6;

  const levelParam = searchParams.get("level") || "1";
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const random = searchParams.get("random") === "true";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.min(80, Math.max(10, Number(searchParams.get("limit")) || 40));

  const { words, counts } = getHskCatalog(version);

  const levelNum = levelParam === "all" ? null : Number(levelParam);
  let filtered = words.filter((w) => {
    if (
      levelNum &&
      levelNum >= 1 &&
      levelNum <= maxLvl &&
      w.hsk_level !== levelNum
    ) {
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

  const items: Array<HskWordItem & { chars: CharBreakdown[] }> = slice.map(
    (w) => ({
      ...w,
      chars: buildCharBreakdown(w.hanzi, undefined, version),
    })
  );

  return NextResponse.json({
    version,
    items,
    total,
    page: safePage,
    totalPages,
    counts,
  });
}
