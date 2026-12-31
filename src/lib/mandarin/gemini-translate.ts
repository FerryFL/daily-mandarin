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
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

const FALLBACK_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-flash-lite-latest",
];

function getGeminiCandidateModels(): string[] {
  const primary = getGeminiModel();
  const seen = new Set<string>([primary]);
  const list = [primary];
  for (const m of FALLBACK_GEMINI_MODELS) {
    if (!seen.has(m)) {
      seen.add(m);
      list.push(m);
    }
  }
  return list;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
): Promise<{ rows: RawGeminiLine[]; usage: GeminiTokenUsage; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diatur di .env");
  }

  const candidateModels = getGeminiCandidateModels();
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

  const systemInstruction = `Kamu adalah editor dan penerjemah subtitle Mandarin (Simplified Chinese) ke Bahasa Indonesia untuk konten belajar bahasa Mandarin (kartun, wawancara jalanan/street talk, vlog) di aplikasi Daily Mandarin.

Tugasmu untuk setiap baris subtitle yang diberikan:

### 1. Proofread Hanzi (hanzi)
- Perbaiki hanya typo homofon/salah dengar dari Whisper ASR berdasarkan alur cerita dan konteks video (misal: "两丁" -> "柳丁", "伴家家酒" -> "办家家酒", "附前" -> "付钱", "孔龙" -> "恐龙", "佩琪" -> "佩奇", "助爸爸" -> "猪爸爸", "五瓶/一瓶" -> nama karakter yang benar sesuai konteks).
- Wajib gunakan Simplified Chinese (简体中文).
- Jika baris Hanzi sudah benar, pertahankan apa adanya tanpa mengedit atau mengubah struktur kalimatnya.

### 2. Gaya Terjemahan Bahasa Indonesia (meaning_id)
- **Natural & Kasual-Sopan:** Gunakan bahasa Indonesia percakapan sehari-hari yang luwes, bukan terjemahan literal/kaku/baku. Pakai "aku/kamu" (dan "Pak/Bu/Nona" jika di Mandarin pakai "先生/小姐"). Pastikan tetap sopan dan sesuai konteks cerita (terutama untuk konten anak/kartun).
- **Nuansa Percakapan:** Gunakan partikel santai seperti "nggak", "banget", "nih", "lho", "dong", "sih", "kok", "ya" secukupnya sesuai konteks agar dialog terasa hidup dan enak dibaca.
- **Istilah Modern, Sehari-hari & Asing:** Terjemahkan istilah sehari-hari secara natural, misalnya:
  - "刷手机" -> "main HP (scrolling HP)"
  - "奶茶" -> "milk tea"
  - "面食" -> "makanan berbahan tepung"
  - "太棒了!" -> "Hebat banget!" / "Keren banget!"
  - "不好意思啊，借过" -> "Permisi, numpang lewat."
  - "婆婆" (pada anak kecil) -> "Nenek" / "Opah"
  - "非常厉害喔" -> "Hebat banget lho!"
  - "其他人都跑光了" -> "Yang lain sudah pada pergi/kabur semua."
  Jika ada kata bahasa asing/lokal yang sedang dijelaskan di video, pertahankan kata aslinya.
- **Konsisten:** Pastikan terjemahan nama karakter (misal: Upin, Ipin, Mei Mei, Opah, Peppa, George), tempat, sapaan, dan istilah berulang selalu konsisten dari baris pertama sampai terakhir.

### 3. Sinkronisasi 1:1
- Jumlah baris dan index "i" pada output HARUS 100% sama persis 1:1 dengan input (jangan digabung, dipisah, dihapus, atau ditambah).
- Kembalikan hanya JSON array sesuai skema tanpa teks atau catatan tambahan.`;

  const userPrompt = `${contextBlock}
Berikut daftar baris subtitle Mandarin (format "index: teks"). Kembalikan JSON array dengan objek {"i": number, "hanzi": string, "meaning_id": string} untuk SEMUA ${lines.length} baris dari index ${startIndex} sampai ${startIndex + lines.length - 1}:

${numberedInput}`;

  const requestPayload = JSON.stringify({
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
  });

  let lastError: Error | null = null;

  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestPayload,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        lastError = new Error(
          `Gemini API (${model}) HTTP ${res.status}: ${errText.slice(0, 220)}`
        );

        // Retry transient 503/429 once before moving to next fallback model
        if ((res.status === 503 || res.status === 429) && attempt < 2) {
          console.warn(
            `[gemini-translate] ${model} HTTP ${res.status}, retrying in 1.5s...`
          );
          await sleep(1500);
          continue;
        }

        // On 503/429/404, try the next fallback Gemini model
        if (res.status === 503 || res.status === 429 || res.status === 404) {
          console.warn(
            `[gemini-translate] ${model} failed (${res.status}), trying next Gemini model...`
          );
          break;
        }

        throw lastError;
      }

      const json = await res.json();
      const parts: Array<{ text?: string; thought?: boolean }> = Array.isArray(
        json?.candidates?.[0]?.content?.parts
      )
        ? json.candidates[0].content.parts
        : [];
      const answerPart =
        parts.find(
          (p) => !p.thought && typeof p.text === "string" && p.text.trim()
        ) ?? parts.find((p) => typeof p.text === "string" && p.text.trim());
      const rawText: string = answerPart?.text ?? "";

      if (!rawText.trim()) {
        const finishReason = json?.candidates?.[0]?.finishReason ?? "unknown";
        lastError = new Error(
          `Gemini API (${model}) mengembalikan respons kosong (finishReason: ${finishReason}).`
        );
        break;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch (parseErr) {
        const finishReason = json?.candidates?.[0]?.finishReason ?? "unknown";
        lastError = new Error(
          `JSON Gemini (${model}) tidak valid (finishReason: ${finishReason}): ${
            parseErr instanceof Error ? parseErr.message : String(parseErr)
          }`
        );
        break;
      }
      if (!Array.isArray(parsed)) {
        lastError = new Error(
          `Format JSON Gemini (${model}) tidak valid (bukan array).`
        );
        break;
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
        model,
      };
    }
  }

  throw lastError ?? new Error("Semua model Gemini gagal merespons.");
}

export async function proofreadAndTranslateWithGemini(
  lines: string[],
  options: {
    title?: string;
    context?: string;
    onProgress?: (done: number, total: number) => void;
  } = {}
): Promise<GeminiProofreadResult> {
  let usedModel = getGeminiModel();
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
    const {
      rows: batchOut,
      usage,
      model: batchModel,
    } = await callGeminiBatch(chunk, start, options);
    usedModel = batchModel;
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
    model: usedModel,
    correctedCount,
    usage: totalUsage,
  };
}
