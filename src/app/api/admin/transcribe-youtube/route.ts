import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { requireAdminUser } from "@/lib/auth-server";
import { segmentAndAnnotate } from "@/lib/mandarin/processor";
import {
  getGeminiModel,
  hasGeminiApiKey,
  proofreadAndTranslateWithGemini,
} from "@/lib/mandarin/gemini-translate";

export const runtime = "nodejs";
export const maxDuration = 300;

const ALLOWED_MODELS = new Set([
  "youtube-cc",
  "tiny",
  "base",
  "small",
  "medium",
  "large-v3-turbo",
]);

interface WhisperSegment {
  start: number;
  end: number;
  text: string;
  meaning_id?: string;
}

interface WhisperScriptResult {
  title?: string;
  duration?: number | null;
  model?: string;
  device?: string;
  elapsedSeconds?: number;
  segmentCount?: number;
  segments?: WhisperSegment[];
  srt?: string;
  srtId?: string;
  error?: string;
}

type PythonStreamEvent =
  | {
      type: "progress";
      stage: string;
      percent: number | null;
      message: string;
    }
  | {
      type: "result";
      data: WhisperScriptResult;
    }
  | {
      type: "error";
      error: string;
    };

function resolvePythonExecutable(): string {
  if (
    process.env.WHISPER_PYTHON_PATH &&
    fs.existsSync(process.env.WHISPER_PYTHON_PATH)
  ) {
    return process.env.WHISPER_PYTHON_PATH;
  }

  const winVenv = path.join(
    process.cwd(),
    ".venv-whisper",
    "Scripts",
    "python.exe"
  );
  if (fs.existsSync(winVenv)) return winVenv;

  const unixVenv = path.join(process.cwd(), ".venv-whisper", "bin", "python");
  if (fs.existsSync(unixVenv)) return unixVenv;

  return process.platform === "win32" ? "python" : "python3";
}

function formatSrtTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hrs = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
    secs
  ).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function buildSrtText(
  segments: WhisperSegment[],
  field: "text" | "meaning_id"
): string {
  const blocks: string[] = [];
  let idx = 0;
  for (const seg of segments) {
    const val = String(seg[field] ?? "").trim();
    if (!val) continue;
    idx++;
    blocks.push(
      `${idx}\n${formatSrtTimestamp(seg.start)} --> ${formatSrtTimestamp(
        seg.end
      )}\n${val}`
    );
  }
  return blocks.join("\n\n") + (blocks.length > 0 ? "\n" : "");
}

function buildAnnotatedPayload(
  parsed: WhisperScriptResult,
  fallbackModel: string,
  meta?: {
    translationProvider?: "gemini" | "google" | null;
    geminiModel?: string | null;
    correctedCount?: number;
    geminiUsage?: { promptTokens: number; outputTokens: number; totalTokens: number } | null;
  }
) {
  const segments = Array.isArray(parsed.segments) ? parsed.segments : [];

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

  const batchId = Date.now();

  for (let i = 0; i < segments.length; i += linesPerSection) {
    const chunk = segments.slice(i, i + linesPerSection);
    const secIdx = sections.length + 1;
    const secTempId = `sec-whisper-${batchId}-${secIdx}`;
    sections.push({
      tempId: secTempId,
      title: `Section ${secIdx}`,
      start_time: chunk[0].start,
      end_time: chunk[chunk.length - 1].end,
    });

    chunk.forEach((seg, cIdx) => {
      const annotated = segmentAndAnnotate(seg.text);
      captions.push({
        tempId: `cap-whisper-${batchId}-${secIdx}-${cIdx}`,
        sectionTempId: secTempId,
        start_time: seg.start,
        end_time: seg.end,
        hanzi: seg.text,
        pinyin: annotated.pinyin,
        meaning_id: seg.meaning_id ?? "",
        meaning_en: "",
        tokens: annotated.tokens,
      });
    });
  }

  return {
    title: parsed.title ?? "",
    duration: parsed.duration ?? null,
    model: parsed.model ?? fallbackModel,
    device: parsed.device ?? "cpu",
    elapsedSeconds: parsed.elapsedSeconds ?? 0,
    srt: parsed.srt ?? "",
    srtId: parsed.srtId ?? "",
    translationProvider: meta?.translationProvider ?? null,
    geminiModel: meta?.geminiModel ?? null,
    correctedCount: meta?.correctedCount ?? 0,
    geminiUsage: meta?.geminiUsage ?? null,
    sections,
    captions,
  };
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body request tidak valid." }, { status: 400 });
  }

  const youtubeId = String(body.youtubeId ?? "").trim();
  const requestedModel = String(body.model ?? "large-v3-turbo").trim();
  const model = ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : "large-v3-turbo";
  const rawMode =
    typeof body.translationMode === "string"
      ? body.translationMode.trim().toLowerCase()
      : "";
  const translationMode: "gemini" | "google" | "none" =
    rawMode === "none" || rawMode === "google" || rawMode === "gemini"
      ? rawMode
      : body.translateId === false
      ? "none"
      : "gemini";
  const translateId = translationMode !== "none";
  const disableVad = body.disableVad === true;
  const videoTitle = typeof body.title === "string" ? body.title.trim() : "";
  const contextHint = typeof body.context === "string" ? body.context.trim() : "";
  const useGeminiForTranslation =
    translationMode === "gemini" && hasGeminiApiKey();

  const clipStart =
    body.clipStart != null && body.clipStart !== ""
      ? Math.max(0, Number(body.clipStart))
      : null;
  const clipEnd =
    body.clipEnd != null && body.clipEnd !== "" ? Number(body.clipEnd) : null;

  if (!youtubeId || !/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) {
    return NextResponse.json(
      {
        error:
          "YouTube ID tidak valid. Masukkan link YouTube yang benar terlebih dahulu.",
      },
      { status: 400 }
    );
  }

  if (clipStart !== null && clipEnd !== null && clipEnd <= clipStart) {
    return NextResponse.json(
      {
        error:
          "Rentang crop tidak valid (waktu selesai harus lebih besar dari waktu mulai).",
      },
      { status: 400 }
    );
  }

  const scriptPath = path.join(process.cwd(), "scripts", "yt_to_srt.py");
  if (!fs.existsSync(scriptPath)) {
    return NextResponse.json(
      { error: "Script scripts/yt_to_srt.py tidak ditemukan." },
      { status: 500 }
    );
  }

  const pythonExe = resolvePythonExecutable();
  const youtubeWatchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
  const isYoutubeCc = model === "youtube-cc";
  const cliArgs = isYoutubeCc
    ? [`--url=${youtubeWatchUrl}`, "--source", "youtube-cc", "--stream"]
    : [`--url=${youtubeWatchUrl}`, "--source", "whisper", "--model", model, "--stream"];
  // When Gemini API key is configured, run Gemini proofread + translate in Node
  // instead of Python Google Translate.
  if (translateId && !useGeminiForTranslation) {
    cliArgs.push("--translate-id");
  }
  if (!isYoutubeCc && disableVad) {
    cliArgs.push("--no-vad");
  }
  const combinedContext = [videoTitle, contextHint].filter(Boolean).join(" — ");
  if (!isYoutubeCc && combinedContext) {
    cliArgs.push(`--context=${combinedContext.slice(0, 200)}`);
  }
  if (clipStart !== null && clipStart > 0) {
    cliArgs.push("--clip-start", String(clipStart));
  }
  if (clipEnd !== null && clipEnd > 0) {
    cliArgs.push("--clip-end", String(clipEnd));
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let sentFinal = false;
      let scriptResult: WhisperScriptResult | null = null;
      let stdoutBuf = "";
      let stderrTail = "";

      const sendLine = (obj: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
          closed = true;
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const child = spawn(pythonExe, [scriptPath, ...cliArgs], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONIOENCODING: "utf-8",
          PYTHONUNBUFFERED: "1",
        },
        windowsHide: true,
      });

      const onAbort = () => {
        if (!child.killed) {
          child.kill();
        }
        closeStream();
      };
      req.signal.addEventListener("abort", onAbort);

      const handleLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("{")) return;

        let ev: PythonStreamEvent;
        try {
          ev = JSON.parse(trimmed) as PythonStreamEvent;
        } catch {
          return;
        }

        if (ev.type === "progress") {
          console.log(
            `[transcribe-youtube] [${ev.stage}] ${ev.message}${
              ev.percent != null ? ` (${ev.percent}%)` : ""
            }`
          );
          sendLine(ev);
        } else if (ev.type === "result") {
          scriptResult = ev.data;
        } else if (ev.type === "error") {
          sentFinal = true;
          sendLine({
            type: "error",
            error: `Transkripsi lokal gagal: ${ev.error}`,
          });
        }
      };

      child.stdout.on("data", (chunk: Buffer) => {
        stdoutBuf += chunk.toString("utf-8");
        let nlIdx: number;
        while ((nlIdx = stdoutBuf.indexOf("\n")) !== -1) {
          const line = stdoutBuf.slice(0, nlIdx);
          stdoutBuf = stdoutBuf.slice(nlIdx + 1);
          handleLine(line);
        }
      });

      child.stderr.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf-8");
        stderrTail = (stderrTail + text).slice(-2000);
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const l of lines) {
          if (l.startsWith("[yt_to_srt]")) {
            // Already logged via structured progress event
            continue;
          }
          console.log(`[whisper-stderr] ${l}`);
        }
      });

      child.on("error", (err) => {
        req.signal.removeEventListener("abort", onAbort);
        if (!sentFinal) {
          sendLine({
            type: "error",
            error: `Gagal menjalankan Python Whisper: ${err.message}`,
          });
        }
        closeStream();
      });

      child.on("close", async (code) => {
        req.signal.removeEventListener("abort", onAbort);
        if (stdoutBuf.trim()) {
          handleLine(stdoutBuf);
        }

        if (scriptResult && !sentFinal) {
          const segments = Array.isArray(scriptResult.segments)
            ? scriptResult.segments
            : [];
          if (segments.length === 0) {
            sentFinal = true;
            sendLine({
              type: "error",
              error: isYoutubeCc
                ? "Subtitle CC berhasil diambil, tetapi tidak ada teks Mandarin pada rentang waktu clip yang dipilih."
                : "Audio berhasil diproses, tetapi tidak ada ucapan Mandarin yang terdeteksi pada rentang video ini.",
            });
            closeStream();
            return;
          }

          let translationProvider: "gemini" | "google" | null =
            translateId && !useGeminiForTranslation ? "google" : null;
          let geminiModelUsed: string | null = null;
          let correctedCount = 0;
          let geminiUsage: {
            promptTokens: number;
            outputTokens: number;
            totalTokens: number;
          } | null = null;

          if (useGeminiForTranslation) {
            const geminiModel = getGeminiModel();
            sendLine({
              type: "progress",
              stage: "translate_id",
              percent: 15,
              message: `AI Proofread Hanzi & Terjemah Konteks (${geminiModel})...`,
            });
            console.log(
              `[transcribe-youtube] [translate_id] Running ${geminiModel} on ${segments.length} segments...`
            );
            try {
              const geminiRes = await proofreadAndTranslateWithGemini(
                segments.map((s) => s.text),
                {
                  title: videoTitle || scriptResult.title || "",
                  context: contextHint,
                  onProgress: (done, total) => {
                    const pct = Math.min(99, Math.round((done / total) * 100));
                    sendLine({
                      type: "progress",
                      stage: "translate_id",
                      percent: pct,
                      message: `Gemini ${geminiModel}: ${done} / ${total} kalimat selesai`,
                    });
                  },
                }
              );

              geminiRes.items.forEach((item, idx) => {
                if (!segments[idx]) return;
                if (item.hanzi) segments[idx].text = item.hanzi;
                if (item.meaning_id) segments[idx].meaning_id = item.meaning_id;
              });
              scriptResult.srt = buildSrtText(segments, "text");
              scriptResult.srtId = buildSrtText(segments, "meaning_id");
              translationProvider = "gemini";
              geminiModelUsed = geminiRes.model;
              correctedCount = geminiRes.correctedCount;
              geminiUsage = geminiRes.usage;

              sendLine({
                type: "progress",
                stage: "translate_id",
                percent: 100,
                message: `Gemini selesai! ${correctedCount} typo Hanzi diperbaiki · ${geminiRes.usage.totalTokens.toLocaleString("id-ID")} token terpakai.`,
              });
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : String(err);
              console.warn(
                "[transcribe-youtube] Gemini proofread/translate failed:",
                errMsg
              );
              sendLine({
                type: "progress",
                stage: "translate_id",
                percent: 100,
                message: `Gemini gagal (${errMsg.slice(0, 120)}) — SRT Mandarin tetap disimpan.`,
              });
            }
          }

          sendLine({
            type: "progress",
            stage: "annotate",
            percent: 100,
            message: "Memproses Pinyin, kamus HSK, & pembagian Section...",
          });

          const payload = buildAnnotatedPayload(scriptResult, model, {
            translationProvider,
            geminiModel: geminiModelUsed,
            correctedCount,
            geminiUsage,
          });
          sentFinal = true;
          sendLine({ type: "done", data: payload });
          closeStream();
          return;
        }

        if (!sentFinal) {
          const detail =
            stderrTail
              .trim()
              .split(/\r?\n/)
              .slice(-3)
              .join(" ") || `Process keluar dengan kode ${code}`;
          sendLine({
            type: "error",
            error: `Transkripsi lokal gagal: ${detail}`,
          });
        }
        closeStream();
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
