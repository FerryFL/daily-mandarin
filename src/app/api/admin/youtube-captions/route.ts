import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import { segmentAndAnnotate } from "@/lib/mandarin/processor";

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  name?: { simpleText?: string };
}

interface RawCue {
  start: number;
  end: number;
  text: string;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function parseYouTubeXml(xml: string): RawCue[] {
  const cues: RawCue[] = [];
  const regex = /<text\s+start="([^"]+)"(?:\s+dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(xml)) !== null) {
    const start = Number(parseFloat(match[1]).toFixed(2));
    const dur = match[2] ? parseFloat(match[2]) : 3;
    const end = Number((start + dur).toFixed(2));
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ""));
    if (text) {
      cues.push({ start, end, text });
    }
  }
  return cues;
}

function parseYouTubeJson3(jsonText: string): RawCue[] {
  try {
    const data = JSON.parse(jsonText);
    const events = Array.isArray(data?.events) ? data.events : [];
    const cues: RawCue[] = [];
    for (const ev of events) {
      if (!Array.isArray(ev.segs) || typeof ev.tStartMs !== "number") continue;
      const text = decodeHtmlEntities(
        ev.segs.map((s: { utf8?: string }) => s.utf8 || "").join("")
      );
      if (!text) continue;
      const start = Number((ev.tStartMs / 1000).toFixed(2));
      const durMs = typeof ev.dDurationMs === "number" ? ev.dDurationMs : 3000;
      const end = Number(((ev.tStartMs + durMs) / 1000).toFixed(2));
      cues.push({ start, end, text });
    }
    return cues;
  } catch {
    return [];
  }
}

async function fetchTrackCues(baseUrl: string): Promise<RawCue[]> {
  // Try json3 first (cleaner), fallback to XML
  const jsonUrl = baseUrl.includes("fmt=")
    ? baseUrl.replace(/fmt=[^&]+/, "fmt=json3")
    : `${baseUrl}&fmt=json3`;

  const resJson = await fetch(jsonUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    },
  });
  if (resJson.ok) {
    const txt = await resJson.text();
    const parsed = parseYouTubeJson3(txt);
    if (parsed.length > 0) return parsed;
  }

  const resXml = await fetch(baseUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    },
  });
  if (!resXml.ok) return [];
  const xml = await resXml.text();
  return parseYouTubeXml(xml);
}

async function fetchCaptionTracks(youtubeId: string): Promise<CaptionTrack[]> {
  // Method 1: YouTube Innertube player endpoint (ANDROID client returns direct captionTracks)
  try {
    const ytRes = await fetch("https://www.youtube.com/youtubei/v1/player", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/19.09.37 (Linux; U; Android 11) gzip",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID",
            clientVersion: "19.09.37",
            androidSdkVersion: 30,
            hl: "en",
            gl: "US",
          },
        },
        videoId: youtubeId,
      }),
    });

    if (ytRes.ok) {
      const json = await ytRes.json();
      const tracks =
        json?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (Array.isArray(tracks) && tracks.length > 0) {
        return tracks as CaptionTrack[];
      }
    }
  } catch {
    // fallback below
  }

  // Method 2: Scrape watch page HTML for captionTracks JSON
  const pageRes = await fetch(`https://www.youtube.com/watch?v=${youtubeId}`, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8",
    },
  });
  if (!pageRes.ok) return [];
  const html = await pageRes.text();
  const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
  if (!match) return [];
  try {
    return JSON.parse(match[1]) as CaptionTrack[];
  } catch {
    return [];
  }
}

function findMatchingCueText(cues: RawCue[], start: number, end: number): string {
  if (cues.length === 0) return "";
  const mid = (start + end) / 2;
  const overlapping = cues.filter(
    (c) => (c.start <= mid && c.end >= mid) || (c.start >= start - 0.5 && c.start <= end - 0.3)
  );
  if (overlapping.length > 0) {
    return overlapping.map((c) => c.text).join(" ");
  }
  return "";
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const youtubeId: string = body.youtubeId;
  const clipStart = Math.max(0, Number(body.clipStart) || 0);
  const clipEnd =
    body.clipEnd != null && body.clipEnd !== "" ? Number(body.clipEnd) : null;

  if (!youtubeId || !/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) {
    return NextResponse.json(
      { error: "YouTube ID tidak valid." },
      { status: 400 }
    );
  }

  const tracks = await fetchCaptionTracks(youtubeId);
  if (tracks.length === 0) {
    return NextResponse.json(
      {
        error:
          "Video YouTube ini tidak memiliki subtitle/CC (atau subtitle-nya hardsub menyatu di video). Silakan upload/paste file .srt secara manual.",
      },
      { status: 404 }
    );
  }

  // Pick Chinese track (prefer Simplified zh-Hans / zh-CN / zh)
  const zhTrack =
    tracks.find((t) => /^zh(-Hans|-CN)?$/i.test(t.languageCode)) ||
    tracks.find((t) => t.languageCode.toLowerCase().startsWith("zh")) ||
    tracks[0];

  const enTrack = tracks.find((t) =>
    t.languageCode.toLowerCase().startsWith("en")
  );
  const idTrack = tracks.find((t) =>
    t.languageCode.toLowerCase().startsWith("id")
  );

  const [zhCuesRaw, enCues, idCues] = await Promise.all([
    fetchTrackCues(zhTrack.baseUrl),
    enTrack ? fetchTrackCues(enTrack.baseUrl) : Promise.resolve([]),
    idTrack ? fetchTrackCues(idTrack.baseUrl) : Promise.resolve([]),
  ]);

  // Filter cues inside [clipStart, clipEnd]
  const zhCues = zhCuesRaw.filter((c) => {
    if (c.end <= clipStart) return false;
    if (clipEnd !== null && c.start >= clipEnd) return false;
    return true;
  });

  if (zhCues.length === 0) {
    return NextResponse.json(
      {
        error:
          "Subtitle ditemukan, tapi tidak ada kalimat dalam rentang crop yang dipilih.",
      },
      { status: 404 }
    );
  }

  // Auto-group into sections (every 4 sentences or ~25 seconds)
  const linesPerSection = 4;
  const sections: Array<{
    tempId: string;
    title: string;
    start_time: number;
    end_time: number;
  }> = [];

  const captions: Array<{
    tempId: string;
    sectionTempId: string;
    start_time: number;
    end_time: number;
    hanzi: string;
    pinyin: string;
    meaning_id: string;
    meaning_en: string;
    tokens: ReturnType<typeof segmentAndAnnotate>["tokens"];
  }> = [];

  for (let i = 0; i < zhCues.length; i += linesPerSection) {
    const chunk = zhCues.slice(i, i + linesPerSection);
    const secIdx = sections.length + 1;
    const secTempId = `sec-yt-${secIdx}`;
    const secStart = Math.max(clipStart, chunk[0].start);
    const secEnd =
      clipEnd !== null
        ? Math.min(clipEnd, chunk[chunk.length - 1].end)
        : chunk[chunk.length - 1].end;

    sections.push({
      tempId: secTempId,
      title: `Section ${secIdx}`,
      start_time: secStart,
      end_time: secEnd,
    });

    chunk.forEach((cue, cIdx) => {
      // Strip inline Latin/Pinyin if video track mixed Chinese + Pinyin on separate lines
      const annotated = segmentAndAnnotate(cue.text);
      const enText = findMatchingCueText(enCues, cue.start, cue.end);
      const idText = findMatchingCueText(idCues, cue.start, cue.end);

      captions.push({
        tempId: `cap-yt-${secIdx}-${cIdx}`,
        sectionTempId: secTempId,
        start_time: Math.max(clipStart, cue.start),
        end_time: clipEnd !== null ? Math.min(clipEnd, cue.end) : cue.end,
        hanzi: cue.text,
        pinyin: annotated.pinyin,
        meaning_id: idText || enText || "",
        meaning_en: enText || "",
        tokens: annotated.tokens,
      });
    });
  }

  return NextResponse.json({
    trackUsed: zhTrack.languageCode,
    availableTracks: tracks.map((t) => t.languageCode),
    sections,
    captions,
  });
}
