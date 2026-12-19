import { pinyin } from "pinyin-pro";
import { HSK_DICTIONARY } from "@/lib/mandarin/hsk-dict";
import fullHskRaw from "@/lib/mandarin/hsk-2-full.json";
import type { CaptionToken, CharBreakdown, HskLevel } from "@/types/mandarin";

type FullHskMap = Record<string, [number, string]>;
const FULL_HSK_DICT = fullHskRaw as unknown as FullHskMap;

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

function lookupWord(word: string): LookupResult | null {
  const local = HSK_DICTIONARY[word];
  const full = FULL_HSK_DICT[word];
  if (!local && !full) return null;

  const fullLevel =
    full && full[0] >= 1 && full[0] <= 6 ? (full[0] as HskLevel) : null;
  const hsk: HskLevel | null = local?.hsk ?? fullLevel;
  const en = local?.en || full?.[1] || "";
  const id = local?.id || en;

  return { hsk, id, en };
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
  contextPinyins?: string[]
): CharBreakdown[] {
  const chars: CharBreakdown[] = [];
  const arr = Array.from(word);
  arr.forEach((ch, idx) => {
    if (!isChineseChar(ch)) return;
    const entry = lookupWord(ch);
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
 * Maximum Forward Matching against the 11,470-word Mandarin + HSK 2.0 dictionary,
 * then fills context-aware Pinyin (from the full sentence via pinyin-pro),
 * HSK level, meanings, and char breakdown.
 */
export function segmentAndAnnotate(sentence: string): {
  pinyin: string;
  tokens: CaptionToken[];
  detectedHsk: HskLevel;
} {
  const chars = Array.from(sentence);
  // Compute context-aware Pinyin array ONCE on the full sentence so polyphonic
  // characters (多音字 like 了 le/liǎo, 的 de/dì, 还 hái/huán) get the exact right reading!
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
    let matchedEntry = lookupWord(ch);

    for (
      let len = Math.min(MAX_WORD_LENGTH, chars.length - i);
      len >= 2;
      len--
    ) {
      const candidate = chars.slice(i, i + len).join("");
      const found = lookupWord(candidate);
      if (found) {
        matchedWord = candidate;
        matchedEntry = found;
        break;
      }
    }

    const wordLen = Array.from(matchedWord).length;
    const contextPinyins = sentencePinyinArr.slice(i, i + wordLen);
    // If single isolated particle still got literary reading when alone in a 1-char sentence
    if (wordLen === 1 && chars.length === 1 && PARTICLE_DEFAULT_PINYIN[matchedWord]) {
      contextPinyins[0] = PARTICLE_DEFAULT_PINYIN[matchedWord];
    }

    const wordPinyin = contextPinyins.join(" ").trim() || pinyin(matchedWord, { toneType: "symbol" });
    const charList = buildCharBreakdown(matchedWord, contextPinyins);

    // Fallback HSK level from highest char HSK if whole word has no HSK 2.0 tag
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

  const levels = tokens
    .map((t) => t.hsk_level)
    .filter((l): l is HskLevel => l !== null);
  const detectedHsk: HskLevel =
    levels.length > 0
      ? (Math.min(
          6,
          Math.max(
            1,
            Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)
          )
        ) as HskLevel)
      : 1;

  return { pinyin: fullPinyin, tokens, detectedHsk };
}

/**
 * Estimates the recommended HSK 2.0 level (1–6) for a whole video
 * based on the 75th percentile of unique HSK-tagged words in its captions.
 */
export function estimateVideoHskLevel(
  captions: Array<{ tokens: CaptionToken[] }>
): HskLevel {
  const uniqueWordLevels = new Map<string, HskLevel>();
  for (const cap of captions) {
    for (const tok of cap.tokens) {
      if (!tok.is_punctuation && tok.hsk_level) {
        uniqueWordLevels.set(tok.text, tok.hsk_level);
      }
    }
  }

  const levels = Array.from(uniqueWordLevels.values()).sort((a, b) => a - b);
  if (levels.length === 0) return 1;

  const p75Index = Math.min(
    levels.length - 1,
    Math.floor(levels.length * 0.75)
  );
  return levels[p75Index];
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

export function parseSrtContent(srtText: string): ParsedSrtCaption[] {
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

    // Pick only lines containing Chinese characters (automatically strips English lines in bilingual SRTs)
    const chineseLines = textLines.filter((l) => CHINESE_CHAR_REGEX.test(l));
    const hanzi = chineseLines.length > 0 ? chineseLines.join(" ") : textLines[0];

    const annotated = segmentAndAnnotate(hanzi);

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
