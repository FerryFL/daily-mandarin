"use client";

let activeAudio: HTMLAudioElement | null = null;
let playbackToken = 0;
const clientBlobCache = new Map<string, string>();
const inFlightFetches = new Map<string, Promise<string>>();
let cachedSpeechVoice: SpeechSynthesisVoice | null = null;

function pickBestMandarinVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const zhVoices = voices.filter((v) =>
    v.lang.toLowerCase().replace("_", "-").startsWith("zh")
  );
  if (zhVoices.length === 0) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase().replace("_", "-");
    let score = 0;

    if (lang === "zh-cn") score += 40;
    else if (lang.startsWith("zh-cn")) score += 35;
    else if (lang.startsWith("zh-tw")) score += 15;

    if (name.includes("natural") || name.includes("neural")) score += 100;
    if (name.includes("xiaoxiao") || name.includes("yunxi") || name.includes("xiaoyi"))
      score += 90;
    if (name.includes("google")) score += 85;
    if (name.includes("online")) score += 60;
    if (name.includes("enhanced") || name.includes("premium")) score += 70;
    if (name.includes("tingting") || name.includes("ting-ting")) score += 50;
    if (!v.localService) score += 20;

    return score;
  };

  return [...zhVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
}

function speakBrowserFallback(text: string, rate = 0.95) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "zh-CN";
  utter.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    cachedSpeechVoice = pickBestMandarinVoice(voices);
  }
  if (cachedSpeechVoice) {
    utter.voice = cachedSpeechVoice;
  }
  window.speechSynthesis.speak(utter);
}

export function stopMandarinAudio() {
  playbackToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

async function fetchAudioBlobUrl(clean: string, rate: number): Promise<string> {
  const cacheKey = `${rate}|${clean}`;
  const existing = clientBlobCache.get(cacheKey);
  if (existing) return existing;

  const pending = inFlightFetches.get(cacheKey);
  if (pending) return pending;

  const promise = (async () => {
    const apiUrl = `/api/tts?text=${encodeURIComponent(clean)}&rate=${encodeURIComponent(String(rate))}`;
    const res = await fetch(apiUrl);
    if (!res.ok) {
      throw new Error(`TTS HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);

    if (clientBlobCache.size >= 120) {
      const oldest = clientBlobCache.keys().next().value;
      if (oldest) {
        const oldUrl = clientBlobCache.get(oldest);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        clientBlobCache.delete(oldest);
      }
    }
    clientBlobCache.set(cacheKey, url);
    return url;
  })().finally(() => {
    inFlightFetches.delete(cacheKey);
  });

  inFlightFetches.set(cacheKey, promise);
  return promise;
}

/**
 * Quietly preloads Mandarin neural TTS audio into memory so playback is 0ms instant on click.
 */
export function preloadMandarin(texts: string[], rate = 0.95) {
  if (typeof window === "undefined") return;
  for (const raw of texts) {
    const clean = raw.trim();
    if (!clean) continue;
    fetchAudioBlobUrl(clean, rate).catch(() => {});
  }
}

/**
 * Plays natural Mandarin neural TTS (Microsoft XiaoxiaoNeural via /api/tts),
 * with client-side blob caching and automatic browser speechSynthesis fallback.
 */
export async function speakMandarin(text: string, rate = 0.95): Promise<void> {
  if (typeof window === "undefined") return;
  const clean = text.trim();
  if (!clean) return;

  stopMandarinAudio();
  const token = playbackToken;

  try {
    const audioUrl = await fetchAudioBlobUrl(clean, rate);
    if (token !== playbackToken) return;
    const audio = new Audio(audioUrl);
    activeAudio = audio;
    await audio.play();
    if (token !== playbackToken) {
      audio.pause();
      audio.currentTime = 0;
    }
  } catch {
    if (token !== playbackToken) return;
    speakBrowserFallback(clean, rate);
  }
}
