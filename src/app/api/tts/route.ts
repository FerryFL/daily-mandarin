import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { r2GetObject, r2PutObject } from "@/lib/r2";

export const runtime = "nodejs";

const VOICE_NAME = "zh-CN-XiaoxiaoNeural";
const MAX_TEXT_LENGTH = 220;
const MAX_CACHE_ENTRIES = 150;

// Lightweight per-IP rate limiter for TTS cache misses (prevents abuse of R2 writes / Azure quota)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_MISSES = 60;
const missTracker = new Map<string, { count: number; resetAt: number }>();

function checkMissRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = missTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    missTracker.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    if (missTracker.size > 500) {
      for (const [k, v] of missTracker.entries()) {
        if (now > v.resetAt) missTracker.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_MISSES) {
    return false;
  }
  entry.count += 1;
  return true;
}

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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function synthesizeWithAzure(
  text: string,
  rate: string
): Promise<Buffer> {
  const apiKey = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim() || "southeastasia";

  if (!apiKey) {
    throw new Error("AZURE_SPEECH_KEY belum dikonfigurasi");
  }

  const ssml = `<speak version="1.0" xml:lang="zh-CN"><voice xml:lang="zh-CN" name="${VOICE_NAME}"><prosody rate="${rate}">${escapeXml(
    text
  )}</prosody></voice></speak>`;

  const res = await fetch(
    `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: "POST",
      cache: "no-store",
      headers: {
        "Ocp-Apim-Subscription-Key": apiKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "KawanMandarin",
      },
      body: ssml,
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Azure TTS HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const arrBuf = await res.arrayBuffer();
  if (arrBuf.byteLength === 0) {
    throw new Error("Azure TTS mengembalikan audio kosong");
  }
  return Buffer.from(arrBuf);
}

export async function GET(req: NextRequest) {
  const rawText = req.nextUrl.searchParams.get("text") ?? "";
  const text = rawText.trim();

  if (!text) {
    return NextResponse.json(
      { error: "Parameter text wajib diisi" },
      { status: 400 }
    );
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `Teks terlalu panjang (maksimal ${MAX_TEXT_LENGTH} karakter)` },
      { status: 400 }
    );
  }

  const rate = normalizeRate(req.nextUrl.searchParams.get("rate"));
  const cacheKey = `${VOICE_NAME}|${rate}|${text}`;

  // 1. In-memory LRU cache hit
  const memCached = audioCache.get(cacheKey);
  if (memCached) {
    setCache(cacheKey, memCached);
    return new NextResponse(Buffer.from(memCached), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-TTS-Cache": "HIT-MEM",
      },
    });
  }

  // 2. Cloudflare R2 persistent cache hit
  const objectHash = crypto
    .createHash("sha256")
    .update(cacheKey)
    .digest("hex")
    .slice(0, 32);
  const r2Key = `tts/${objectHash}.mp3`;

  const r2Cached = await r2GetObject(r2Key);
  if (r2Cached) {
    setCache(cacheKey, r2Cached);
    return new NextResponse(Buffer.from(r2Cached), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-TTS-Cache": "HIT-R2",
      },
    });
  }

  // 3. Rate-limit new synthesis requests per IP
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (!checkMissRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan suara baru. Coba lagi sebentar." },
      { status: 429 }
    );
  }

  // 4. Synthesize audio via official Azure AI Speech TTS
  try {
    const buffer = await synthesizeWithAzure(text, rate);
    const bytes = new Uint8Array(buffer);
    setCache(cacheKey, bytes);

    // Persist to Cloudflare R2 so future requests never hit Azure again
    const savedToR2 = await r2PutObject(r2Key, bytes, "audio/mpeg");

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-TTS-Cache": savedToR2 ? "MISS-SAVED-R2" : "MISS",
        "X-TTS-Provider": "azure",
      },
    });
  } catch (err) {
    console.error("GET /api/tts error:", err);
    return NextResponse.json(
      { error: "Gagal membuat suara Mandarin" },
      { status: 503 }
    );
  }
}
