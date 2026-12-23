/**
 * Context-aware Mandarin SRT proofreading & Indonesian translation via Gemini API (Google AI Studio).
 * Fixes Whisper ASR homophone typos and produces natural Indonesian translations.
 */

export interface GeminiProofreadItem {
  hanzi: string;
  meaning_id: string;
}

export interface GeminiTokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface GeminiProofreadResult {
  items: GeminiProofreadItem[];
  model: string;
  correctedCount: number;
  usage: GeminiTokenUsage;
}

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
}

interface RawGeminiLine {
  i: number;
  hanzi: string;
  meaning_id: string;
}

async function callGeminiBatch(
  lines: string[],
  startIndex: number,
  options: { title?: string; context?: string }
): Promise<{ rows: RawGeminiLine[]; usage: GeminiTokenUsage }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur di .env");
  }

  const model = getGeminiModel();
  const numberedInput = lines
    .map((text, idx) => `${startIndex + idx}: ${text}`)
    .join("\n");

  const contextLines: string[] = [];
  if (options.title?.trim()) {
    contextLines.push(`Judul Video: ${options.title.trim()}`);
  }
  if (options.context?.trim()) {
    contextLines.push(`Konteks / Nama Tokoh: ${options.context.trim()}`);
  }
  const contextBlock =
    contextLines.length > 0
      ? `\nInformasi Konteks Video:\n${contextLines.join("\n")}\n`
      : "";

  const systemInstruction = `Kamu adalah editor subtitle Mandarin (Simplified Chinese) dan penerjemah Bahasa Indonesia profesional untuk aplikasi belajar bahasa Mandarin (Daily Mandarin).

Tugasmu untuk setiap baris subtitle yang diberikan:
1. PROOFREAD HANZI: Perbaiki typo homofon/salah dengar dari Whisper ASR berdasarkan alur cerita dan konteks video (misal: "两丁" -> "柳丁", "伴家家酒" -> "办家家酒", "附前" -> "付钱", "孔龙" -> "恐龙", "佩琪" -> "佩奇", "助爸爸" -> "猪爸爸", "五瓶/一瓶" -> nama karakter yang benar sesuai konteks).
   - Wajib gunakan Simplified Chinese (简体中文).
   - Jangan menggabungkan, menghapus, atau menambah jumlah baris. Jumlah output HARUS sama persis dengan input, dengan index "i" yang sama.
   - Jika baris Hanzi sudah benar, pertahankan apa adanya.
2. TERJEMAHAN BAHASA INDONESIA (meaning_id): Terjemahkan setiap baris ke Bahasa Indonesia yang natural, luwes, dan sesuai konteks percakapan (bukan terjemahan literal kaku).
   - Contoh: "太棒了!" -> "Hebat banget!" / "Keren banget!" (bukan "Besar!").
   - Contoh: "不好意思啊，借过" -> "Permisi, numpang lewat." (bukan "saya meminjamnya").
   - Contoh: "婆婆" pada anak kecil -> "Nenek" / "Opah" (bukan "ibu mertua").
   - Contoh: "非常厉害喔" -> "Hebat banget lho!" (bukan "Sangat kuat").
   - Contoh: "其他人都跑光了" -> "Yang lain sudah pada pergi/kabur semua."
   - Gunakan nama karakter yang natural dalam Bahasa Indonesia (misal: Upin, Ipin, Mei Mei, Opah, Peppa, George).
   - Pastikan terjemahan selalu sopan dan sesuai konteks cerita (terutama untuk konten anak/kartun).`;

  const userPrompt = `${contextBlock}
Berikut daftar baris subtitle Mandarin (format "index: teks"). Kembalikan JSON array dengan objek {"i": number, "hanzi": string, "meaning_id": string} untuk SEMUA ${lines.length} baris dari index ${startIndex} sampai ${startIndex + lines.length - 1}:

${numberedInput}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
        responseSchema: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              i: { type: "INTEGER" },
              hanzi: { type: "STRING" },
              meaning_id: { type: "STRING" },
            },
            required: ["i", "hanzi", "meaning_id"],
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  const parts: Array<{ text?: string; thought?: boolean }> = Array.isArray(
    json?.candidates?.[0]?.content?.parts
  )
    ? json.candidates[0].content.parts
    : [];
  const answerPart =
    parts.find((p) => !p.thought && typeof p.text === "string" && p.text.trim()) ??
    parts.find((p) => typeof p.text === "string" && p.text.trim());
  const rawText: string = answerPart?.text ?? "";

  if (!rawText.trim()) {
    const finishReason = json?.candidates?.[0]?.finishReason ?? "unknown";
    throw new Error(
      `Gemini API mengembalikan respons kosong (finishReason: ${finishReason}).`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (parseErr) {
    const finishReason = json?.candidates?.[0]?.finishReason ?? "unknown";
    throw new Error(
      `JSON Gemini tidak valid (finishReason: ${finishReason}): ${
        parseErr instanceof Error ? parseErr.message : String(parseErr)
      }`
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error("Format JSON Gemini tidak valid (bukan array).");
  }

  const meta = json?.usageMetadata ?? {};
  const promptTokens = Number(meta.promptTokenCount) || 0;
  const outputTokens =
    (Number(meta.candidatesTokenCount) || 0) +
    (Number(meta.thoughtsTokenCount) || 0);
  const totalTokens =
    Number(meta.totalTokenCount) || promptTokens + outputTokens;

  return {
    rows: parsed as RawGeminiLine[],
    usage: { promptTokens, outputTokens, totalTokens },
  };
}

export async function proofreadAndTranslateWithGemini(
  lines: string[],
  options: {
    title?: string;
    context?: string;
    onProgress?: (done: number, total: number) => void;
  } = {}
): Promise<GeminiProofreadResult> {
  const model = getGeminiModel();
  const total = lines.length;
  const results: GeminiProofreadItem[] = lines.map((h) => ({
    hanzi: h,
    meaning_id: "",
  }));

  // 40 lines per batch keeps rich story context while preventing output JSON truncation
  const batchSize = 40;
  let correctedCount = 0;
  const totalUsage: GeminiTokenUsage = {
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };

  for (let start = 0; start < total; start += batchSize) {
    const chunk = lines.slice(start, start + batchSize);
    const { rows: batchOut, usage } = await callGeminiBatch(
      chunk,
      start,
      options
    );
    totalUsage.promptTokens += usage.promptTokens;
    totalUsage.outputTokens += usage.outputTokens;
    totalUsage.totalTokens += usage.totalTokens;

    const byIndex = new Map<number, RawGeminiLine>();
    for (const item of batchOut) {
      if (typeof item?.i === "number") {
        byIndex.set(item.i, item);
      }
    }

    for (let offset = 0; offset < chunk.length; offset++) {
      const globalIdx = start + offset;
      const matched = byIndex.get(globalIdx) ?? batchOut[offset];
      if (!matched) continue;

      const origHanzi = chunk[offset].trim();
      const nextHanzi = String(matched.hanzi ?? "").trim() || origHanzi;
      const nextId = String(matched.meaning_id ?? "").trim();

      if (nextHanzi !== origHanzi) {
        correctedCount++;
      }

      results[globalIdx] = {
        hanzi: nextHanzi,
        meaning_id: nextId,
      };
    }

    options.onProgress?.(Math.min(total, start + chunk.length), total);
  }

  return {
    items: results,
    model,
    correctedCount,
    usage: totalUsage,
  };
}
