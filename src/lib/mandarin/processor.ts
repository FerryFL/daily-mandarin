import { pinyin } from "pinyin-pro";
import { HSK_DICTIONARY } from "@/lib/mandarin/hsk-dict";
import fullHskRaw from "@/lib/mandarin/hsk-full.json";
import {
  HSK_LEVELS_BY_VERSION,
  type CaptionToken,
  type CharBreakdown,
  type HskLevel,
  type HskVersion,
} from "@/types/mandarin";

/**
 * Unified HSK 2.0 + HSK 3.0 (2025 Final Syllabus) dataset (11,085 unique words):
 * [hsk2Level (0..6), hsk3Level (0..7 where 7 = HSK 7-9), englishMeaning]
 *
 * HSK 3.0 word data: hsk3-vocabulary by Yujay (hanzidrill.com/open-data), CC BY 4.0.
 * Official word list from CLEC 《中文水平考试 HSK 考试大纲》 (Nov 2025).
 */
export type FullHskEntry = [number, number, string];
export type FullHskMap = Record<string, FullHskEntry>;
export const FULL_HSK_DICT = fullHskRaw as unknown as FullHskMap;

const CHINESE_CHAR_REGEX = /[\u4e00-\u9fff]/;
const PUNCTUATION_REGEX = /^[\s\p{P}\p{S}]+$/u;
const MAX_WORD_LENGTH = 4;

export function isChineseChar(ch: string): boolean {
  return CHINESE_CHAR_REGEX.test(ch);
}

export function isPunctuationOrSpace(str: string): boolean {
  return PUNCTUATION_REGEX.test(str);
}

interface LookupResult {
  hsk: HskLevel | null;
  id: string;
  en: string;
}

function extractLevelFromEntry(
  full: FullHskEntry | undefined,
  version: HskVersion
): HskLevel | null {
  if (!full) return null;
  if (version === "3.0") {
    const lvl3 = full[1];
    return lvl3 >= 1 && lvl3 <= 7 ? (lvl3 as HskLevel) : null;
  }
  const lvl2 = full[0];
  return lvl2 >= 1 && lvl2 <= 6 ? (lvl2 as HskLevel) : null;
}

function lookupWord(
  word: string,
  version: HskVersion = "3.0"
): LookupResult | null {
  const local = HSK_DICTIONARY[word];
  const full = FULL_HSK_DICT[word];
  if (!local && !full) return null;

  const fullLevel = extractLevelFromEntry(full, version);
  const hsk: HskLevel | null =
    version === "3.0"
      ? fullLevel ?? (local?.hsk ?? null)
      : local?.hsk ?? fullLevel;
  const en = local?.en || full?.[2] || "";
  const id = local?.id || en;

  return { hsk, id, en };
}

/**
 * Dynamically resolves the HSK level of a Hanzi word or character
 * for the requested HSK version ("2.0" or "3.0").
 */
export function getWordHskLevel(
  hanzi: string,
  version: HskVersion = "3.0",
  fallback?: HskLevel | null
): HskLevel | null {
  const trimmed = hanzi.trim();
  if (!trimmed) return null;

  const full = FULL_HSK_DICT[trimmed];
  const local = HSK_DICTIONARY[trimmed];

  if (version === "3.0") {
    const lvl3 = extractLevelFromEntry(full, "3.0");
    if (lvl3) return lvl3;
    // Fallback to highest component character's HSK 3.0 level
    const chars = Array.from(trimmed).filter(isChineseChar);
    if (chars.length > 1) {
      const charLevels = chars
        .map((c) => extractLevelFromEntry(FULL_HSK_DICT[c], "3.0"))
        .filter((l): l is HskLevel => l !== null);
      if (charLevels.length > 0) {
        return Math.max(...charLevels) as HskLevel;
      }
    }
    return local?.hsk ?? fallback ?? null;
  }

  // HSK 2.0
  const lvl2 = local?.hsk ?? extractLevelFromEntry(full, "2.0");
  if (lvl2) return lvl2;

  const chars = Array.from(trimmed).filter(isChineseChar);
  if (chars.length > 1) {
    const charLevels = chars
      .map(
        (c) =>
          HSK_DICTIONARY[c]?.hsk ?? extractLevelFromEntry(FULL_HSK_DICT[c], "2.0")
      )
      .filter((l): l is HskLevel => l !== null);
    if (charLevels.length > 0) {
      return Math.max(...charLevels) as HskLevel;
    }
  }

  if (fallback && fallback >= 1 && fallback <= 6) {
    return fallback;
  }
  return null;
}

export function resolveCharsForVersion(
  chars: CharBreakdown[] | undefined,
  version: HskVersion
): CharBreakdown[] {
  if (!chars || chars.length === 0) return [];
  return chars.map((ch) => ({
    ...ch,
    hsk_level: getWordHskLevel(ch.char, version, ch.hsk_level),
  }));
}

export function resolveTokenForVersion(
  token: CaptionToken,
  version: HskVersion
): CaptionToken {
  if (token.is_punctuation) return token;
  return {
    ...token,
    hsk_level: getWordHskLevel(token.text, version, token.hsk_level),
    chars: token.chars ? resolveCharsForVersion(token.chars, version) : undefined,
  };
}

const PARTICLE_DEFAULT_PINYIN: Record<string, string> = {
  "了": "le",
  "的": "de",
  "吗": "ma",
  "呢": "ne",
  "吧": "ba",
  "着": "zhe",
  "啊": "a",
};

/**
 * Generates character-by-character breakdown for a Chinese word,
 * preferring context-aware Pinyin from the full sentence when provided.
 */
export function buildCharBreakdown(
  word: string,
  contextPinyins?: string[],
  version: HskVersion = "3.0"
): CharBreakdown[] {
  const chars: CharBreakdown[] = [];
  const arr = Array.from(word);
  arr.forEach((ch, idx) => {
    if (!isChineseChar(ch)) return;
    const entry = lookupWord(ch, version);
    const ctxPy = contextPinyins?.[idx]?.trim();
    const charPy =
      ctxPy ||
      PARTICLE_DEFAULT_PINYIN[ch] ||
      pinyin(ch, { toneType: "symbol" });

    chars.push({
      char: ch,
      pinyin: charPy,
      meaning_id: entry?.id || "",
      meaning_en: entry?.en || "",
      hsk_level: entry?.hsk ?? null,
    });
  });
  return chars;
}

/**
 * Segments a Chinese sentence into word-level CaptionTokens using
 * Maximum Forward Matching against the 11,085-word Mandarin + HSK 2.0/3.0 (2025) dictionary,
 * then fills context-aware Pinyin (from the full sentence via pinyin-pro),
 * HSK level, meanings, and char breakdown.
 */
export function segmentAndAnnotate(
  sentence: string,
  version: HskVersion = "3.0"
): {
  pinyin: string;
  tokens: CaptionToken[];
  detectedHsk: HskLevel;
} {
  const chars = Array.from(sentence);
  const sentencePinyinArr = pinyin(sentence, {
    toneType: "symbol",
    type: "array",
  });
  const tokens: CaptionToken[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // Group non-Chinese characters (punctuation, whitespace, ASCII numbers/words)
    if (!isChineseChar(ch)) {
      let nonZh = ch;
      let j = i + 1;
      while (j < chars.length && !isChineseChar(chars[j])) {
        if (isPunctuationOrSpace(ch) !== isPunctuationOrSpace(chars[j])) break;
        nonZh += chars[j];
        j++;
      }
      tokens.push({
        text: nonZh,
        pinyin: "",
        meaning_id: "",
        meaning_en: "",
        hsk_level: null,
        is_punctuation: true,
      });
      i = j;
      continue;
    }

    // Try Maximum Forward Matching (up to MAX_WORD_LENGTH) across full 11,470-word dict
    let matchedWord = ch;
    let matchedEntry = lookupWord(ch, version);

    for (
      let len = Math.min(MAX_WORD_LENGTH, chars.length - i);
      len >= 2;
      len--
    ) {
      const candidate = chars.slice(i, i + len).join("");
      const found = lookupWord(candidate, version);
      if (found) {
        matchedWord = candidate;
        matchedEntry = found;
        break;
      }
    }

    const wordLen = Array.from(matchedWord).length;
    const contextPinyins = sentencePinyinArr.slice(i, i + wordLen);
    if (wordLen === 1 && chars.length === 1 && PARTICLE_DEFAULT_PINYIN[matchedWord]) {
      contextPinyins[0] = PARTICLE_DEFAULT_PINYIN[matchedWord];
    }

    const wordPinyin =
      contextPinyins.join(" ").trim() ||
      pinyin(matchedWord, { toneType: "symbol" });
    const charList = buildCharBreakdown(matchedWord, contextPinyins, version);

    // Fallback HSK level from highest char HSK if whole word has no HSK tag
    let hskLevel: HskLevel | null = matchedEntry?.hsk ?? null;
    if (!hskLevel && charList.length > 0) {
      const charLevels = charList
        .map((c) => c.hsk_level)
        .filter((l): l is HskLevel => l !== null);
      if (charLevels.length > 0) {
        hskLevel = Math.max(...charLevels) as HskLevel;
      }
    }

    tokens.push({
      text: matchedWord,
      pinyin: wordPinyin,
      meaning_id: matchedEntry?.id ?? "",
      meaning_en: matchedEntry?.en ?? "",
      hsk_level: hskLevel,
      chars: charList,
    });

    i += Array.from(matchedWord).length;
  }

  const fullPinyin = pinyin(sentence, { toneType: "symbol" });
  const maxLvl = version === "3.0" ? 7 : 6;

  const levels = tokens
    .map((t) => t.hsk_level)
    .filter((l): l is HskLevel => l !== null);
  const detectedHsk: HskLevel =
    levels.length > 0
      ? (Math.min(
          maxLvl,
          Math.max(
            1,
            Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)
          )
        ) as HskLevel)
      : 1;

  return { pinyin: fullPinyin, tokens, detectedHsk };
}

export interface VideoHskAnalysis {
  recommendedLevel: HskLevel;
  suggestedRange: [HskLevel, HskLevel];
  totalWordTokens: number;
  taggedWordTokens: number;
  uniqueWordCount: number;
  countsByLevel: Record<HskLevel, number>;
  percentByLevel: Record<HskLevel, number>;
  cumulativeCoverage: Record<HskLevel, number>;
  nonHskCount: number;
  nonHskPercent: number;
  charsPerSecond: number | null;
  speechPace: "slow" | "normal" | "fast" | null;
}

const COVERAGE_TARGET = 0.8;

function makeEmptyLevelRecord(): Record<HskLevel, number> {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
}

/**
 * Analyzes a video's captions using token-frequency-weighted HSK coverage
 * (comprehensible input model: finds the lowest HSK level covering >= 80%
 * of spoken HSK-tagged word occurrences) plus optional speech-rate metrics.
 */
export function analyzeVideoHsk(
  captions: Array<{
    tokens: CaptionToken[];
    start_time?: number;
    end_time?: number;
  }>,
  version: HskVersion = "3.0"
): VideoHskAnalysis {
  const levelList = HSK_LEVELS_BY_VERSION[version];
  const maxAllowed = version === "3.0" ? 7 : 6;

  const countsByLevel = makeEmptyLevelRecord();
  const uniqueWords = new Set<string>();
  let totalWordTokens = 0;
  let taggedWordTokens = 0;
  let nonHskCount = 0;
  let totalHanziForRate = 0;
  let totalSpokenSeconds = 0;

  for (const cap of captions) {
    let captionHanziCount = 0;

    for (const tok of cap.tokens) {
      if (tok.is_punctuation) continue;
      if (!CHINESE_CHAR_REGEX.test(tok.text)) continue;

      totalWordTokens++;
      uniqueWords.add(tok.text);

      for (const ch of Array.from(tok.text)) {
        if (isChineseChar(ch)) captionHanziCount++;
      }

      const resolvedLevel = getWordHskLevel(tok.text, version, tok.hsk_level);
      if (resolvedLevel && resolvedLevel >= 1 && resolvedLevel <= maxAllowed) {
        countsByLevel[resolvedLevel]++;
        taggedWordTokens++;
      } else {
        nonHskCount++;
      }
    }

    if (
      captionHanziCount > 0 &&
      typeof cap.start_time === "number" &&
      typeof cap.end_time === "number" &&
      cap.end_time > cap.start_time
    ) {
      totalHanziForRate += captionHanziCount;
      totalSpokenSeconds += Math.min(cap.end_time - cap.start_time, 15);
    }
  }

  const percentByLevel = makeEmptyLevelRecord();
  const cumulativeCoverage = makeEmptyLevelRecord();

  if (totalWordTokens > 0) {
    for (const lvl of levelList) {
      percentByLevel[lvl] = Math.round(
        (countsByLevel[lvl] / totalWordTokens) * 100
      );
    }
  }

  const nonHskPercent =
    totalWordTokens > 0
      ? Math.round((nonHskCount / totalWordTokens) * 100)
      : 0;

  let recommendedLevel: HskLevel = 1;
  const cumulativeRatio = makeEmptyLevelRecord();

  if (taggedWordTokens > 0) {
    let running = 0;
    let found = false;
    for (const lvl of levelList) {
      running += countsByLevel[lvl];
      const ratio = running / taggedWordTokens;
      cumulativeRatio[lvl] = ratio;
      cumulativeCoverage[lvl] = Math.round(ratio * 100);
      if (!found && ratio >= COVERAGE_TARGET) {
        recommendedLevel = lvl;
        found = true;
      }
    }
    if (!found) {
      recommendedLevel = maxAllowed as HskLevel;
    }
  }

  let minRange: HskLevel = recommendedLevel;
  let maxRange: HskLevel = recommendedLevel;
  if (taggedWordTokens > 0) {
    if (
      recommendedLevel > 1 &&
      cumulativeRatio[(recommendedLevel - 1) as HskLevel] >= 0.65
    ) {
      minRange = (recommendedLevel - 1) as HskLevel;
    } else if (
      recommendedLevel < maxAllowed &&
      cumulativeRatio[recommendedLevel] < 0.85
    ) {
      maxRange = (recommendedLevel + 1) as HskLevel;
    }
  }

  const charsPerSecond =
    totalSpokenSeconds >= 2
      ? Number((totalHanziForRate / totalSpokenSeconds).toFixed(1))
      : null;

  let speechPace: "slow" | "normal" | "fast" | null = null;
  if (charsPerSecond !== null) {
    if (charsPerSecond < 2.5) speechPace = "slow";
    else if (charsPerSecond <= 4.0) speechPace = "normal";
    else speechPace = "fast";
  }

  return {
    recommendedLevel,
    suggestedRange: [minRange, maxRange],
    totalWordTokens,
    taggedWordTokens,
    uniqueWordCount: uniqueWords.size,
    countsByLevel,
    percentByLevel,
    cumulativeCoverage,
    nonHskCount,
    nonHskPercent,
    charsPerSecond,
    speechPace,
  };
}

/**
 * Estimates the recommended HSK level for a whole video
 * based on token-frequency-weighted coverage (80% threshold).
 */
export function estimateVideoHskLevel(
  captions: Array<{
    tokens: CaptionToken[];
    start_time?: number;
    end_time?: number;
  }>,
  version: HskVersion = "3.0"
): HskLevel {
  return analyzeVideoHsk(captions, version).recommendedLevel;
}

export interface ParsedSrtCaption {
  line_order: number;
  start_time: number;
  end_time: number;
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string;
  tokens: CaptionToken[];
}

function parseSrtTimestamp(ts: string): number {
  const cleaned = ts.trim().replace(",", ".");
  const parts = cleaned.split(":");
  if (parts.length !== 3) return 0;
  const hours = parseFloat(parts[0]) || 0;
  const minutes = parseFloat(parts[1]) || 0;
  const seconds = parseFloat(parts[2]) || 0;
  return Number((hours * 3600 + minutes * 60 + seconds).toFixed(3));
}

export function parseSrtContent(
  srtText: string,
  version: HskVersion = "3.0"
): ParsedSrtCaption[] {
  const normalized = srtText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n\s*\n/);
  const results: ParsedSrtCaption[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;

    const timeLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeLineIdx === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIdx].split("-->");
    const start_time = parseSrtTimestamp(startRaw || "00:00:00,000");
    const end_time = parseSrtTimestamp(endRaw || "00:00:03,000");

    const textLines = lines.slice(timeLineIdx + 1);
    if (textLines.length === 0) continue;

    const chineseLines = textLines.filter((l) => CHINESE_CHAR_REGEX.test(l));
    const hanzi = chineseLines.length > 0 ? chineseLines.join(" ") : textLines[0];

    const annotated = segmentAndAnnotate(hanzi, version);

    results.push({
      line_order: results.length + 1,
      start_time,
      end_time,
      hanzi,
      pinyin: annotated.pinyin,
      meaning_id: "",
      meaning_en: "",
      tokens: annotated.tokens,
    });
  }

  return results;
}

export function parseTranslationSrt(
  srtText: string
): Array<{ start_time: number; end_time: number; text: string }> {
  const normalized = srtText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n\s*\n/);
  const results: Array<{ start_time: number; end_time: number; text: string }> =
    [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;

    const timeLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeLineIdx === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIdx].split("-->");
    const start_time = parseSrtTimestamp(startRaw || "00:00:00,000");
    const end_time = parseSrtTimestamp(endRaw || "00:00:03,000");
    const text = lines.slice(timeLineIdx + 1).join(" ").trim();
    if (text) {
      results.push({ start_time, end_time, text });
    }
  }

  return results;
}

export function extractYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.replace("/", "").slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get("v");
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

    const pathMatch = url.pathname.match(
      /\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/
    );
    if (pathMatch) return pathMatch[1];
  } catch {
    const regexMatch = trimmed.match(
      /(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/
    );
    if (regexMatch) return regexMatch[1];
  }

  return null;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}
