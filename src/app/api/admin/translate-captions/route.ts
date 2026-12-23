import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import {
  hasGeminiApiKey,
  proofreadAndTranslateWithGemini,
} from "@/lib/mandarin/gemini-translate";

export const runtime = "nodejs";
export const maxDuration = 180;

async function gtxTranslate(text: string): Promise<string> {
  const params = new URLSearchParams({
    client: "gtx",
    sl: "zh-CN",
    tl: "id",
    dt: "t",
  });
  const body = new URLSearchParams({ q: text });
  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent": "Mozilla/5.0",
      },
      body: body.toString(),
    }
  );
  if (!res.ok) {
    throw new Error(`Google Translate HTTP ${res.status}`);
  }
  const data = await res.json();
  const parts = Array.isArray(data) && Array.isArray(data[0]) ? data[0] : [];
  return parts
    .map((p: unknown) => (Array.isArray(p) && p[0] ? String(p[0]) : ""))
    .join("")
    .trim();
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const lines: string[] = Array.isArray(body.lines)
      ? body.lines.map((l: unknown) => String(l ?? "").replace(/\r?\n/g, " ").trim())
      : [];
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const context = typeof body.context === "string" ? body.context.trim() : "";
    const preferredProvider =
      typeof body.provider === "string" ? body.provider : "auto";

    if (lines.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada kalimat Mandarin untuk diterjemahkan." },
        { status: 400 }
      );
    }

    // 1. Try Gemini 2.5 Flash first when GEMINI_API_KEY is configured
    let geminiError: string | null = null;
    if (preferredProvider !== "google" && hasGeminiApiKey()) {
      try {
        const res = await proofreadAndTranslateWithGemini(lines, {
          title,
          context,
        });
        const translations = res.items.map((it) => it.meaning_id);
        const correctedHanzi = res.items.map((it) => it.hanzi);
        const translatedCount = translations.filter((t) => t.length > 0).length;

        return NextResponse.json({
          provider: "gemini",
          model: res.model,
          translations,
          correctedHanzi,
          translatedCount,
          correctedCount: res.correctedCount,
          usage: res.usage,
        });
      } catch (err) {
        geminiError =
          err instanceof Error ? err.message : "Gemini API gagal merespons.";
        console.warn("[translate-captions] Gemini fallback to Google:", geminiError);
        if (preferredProvider === "gemini") {
          return NextResponse.json(
            { error: `Gemini gagal: ${geminiError}` },
            { status: 502 }
          );
        }
      }
    }

    // 2. Fallback: Free Google Translate GTX endpoint
    const translations: string[] = new Array(lines.length).fill("");
    const batchSize = 15;

    for (let i = 0; i < lines.length; i += batchSize) {
      const chunk = lines.slice(i, i + batchSize);
      let chunkResult: string[] | null = null;

      try {
        const joined = chunk.join("\n");
        if (joined.length <= 4200) {
          const translated = await gtxTranslate(joined);
          const split = translated.split(/\r?\n/).map((s) => s.trim());
          if (split.length === chunk.length) {
            chunkResult = split;
          }
        }
      } catch {
        // fall back to single-line translation
      }

      if (!chunkResult) {
        chunkResult = [];
        for (const line of chunk) {
          if (!line) {
            chunkResult.push("");
            continue;
          }
          try {
            chunkResult.push(await gtxTranslate(line));
          } catch {
            chunkResult.push("");
          }
        }
      }

      chunkResult.forEach((t, idx) => {
        translations[i + idx] = t;
      });
    }

    const translatedCount = translations.filter((t) => t.length > 0).length;
    if (translatedCount === 0) {
      return NextResponse.json(
        { error: "Gagal menerjemahkan kalimat. Coba lagi beberapa saat." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      provider: "google",
      translations,
      translatedCount,
      correctedCount: 0,
      fallbackReason: geminiError,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat menerjemahkan.",
      },
      { status: 500 }
    );
  }
}
