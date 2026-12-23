import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";

const VOICE_NAME = "zh-CN-XiaoxiaoNeural";
const MAX_TEXT_LENGTH = 220;
const MAX_CACHE_ENTRIES = 150;

// In-memory LRU cache for generated MP3 buffers
const audioCache = new Map<string, Uint8Array>();

function setCache(key: string, data: Uint8Array) {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  } else if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
  audioCache.set(key, data);
}

function normalizeRate(rawRate: string | null): string {
  // Accept e.g. "-10%", "-5%", "+0%" or numeric multiplier like "0.9"
  if (!rawRate) return "-5%";
  const trimmed = rawRate.trim();
  if (/^[+-]?\d{1,2}%$/.test(trimmed)) {
    return trimmed.startsWith("+") || trimmed.startsWith("-")
      ? trimmed
      : `+${trimmed}`;
  }
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 0.5 && num <= 1.5) {
    const pct = Math.round((num - 1) * 100);
    return `${pct >= 0 ? "+" : ""}${pct}%`;
  }
  return "-5%";
}

export async function GET(req: NextRequest) {
  const rawText = req.nextUrl.searchParams.get("text") ?? "";
  const text = rawText.trim();

  if (!text) {
    return NextResponse.json({ error: "Parameter text wajib diisi" }, { status: 400 });
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `Teks terlalu panjang (maksimal ${MAX_TEXT_LENGTH} karakter)` },
      { status: 400 }
    );
  }

  const rate = normalizeRate(req.nextUrl.searchParams.get("rate"));
  const cacheKey = `${VOICE_NAME}|${rate}|${text}`;

  const cached = audioCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    setCache(cacheKey, cached);
    return new NextResponse(Buffer.from(cached), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=604800, immutable",
        "X-TTS-Cache": "HIT",
      },
    });
  }

  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      VOICE_NAME,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(text, { rate });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buffer = Buffer.concat(chunks);

    if (buffer.length === 0) {
      throw new Error("Empty audio stream");
    }

    const bytes = new Uint8Array(buffer);
    setCache(cacheKey, bytes);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=604800, immutable",
        "X-TTS-Cache": "MISS",
      },
    });
  } catch (err) {
    console.error("GET /api/tts error:", err);
    return NextResponse.json(
      { error: "Gagal membuat suara Mandarin" },
      { status: 502 }
    );
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}
