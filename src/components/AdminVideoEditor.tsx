"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileUp,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Youtube,
  Layers,
  Scissors,
  ListVideo,
  MessageSquareText,
  SlidersHorizontal,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { HskBadge } from "@/components/HskBadge";
import { useToast } from "@/components/ToastProvider";
import {
  VideoCropper,
  MAX_CLIP_DURATION_SECONDS,
} from "@/components/VideoCropper";
import {
  analyzeVideoHsk,
  extractYoutubeId,
  parseSrtContent,
  parseTranslationSrt,
  segmentAndAnnotate,
  slugify,
} from "@/lib/mandarin/processor";
import {
  formatHskLevelLabel,
  formatHskRangeLabel,
  type CaptionToken,
  type HskLevel,
  type MandarinCaption,
  type MandarinSection,
  type MandarinVideo,
  type VideoSourceType,
} from "@/types/mandarin";

interface EditableSection {
  tempId: string;
  title: string;
  start_time: number;
  end_time: number;
}

interface EditableCaption {
  tempId: string;
  sectionTempId: string;
  start_time: number;
  end_time: number;
  hanzi: string;
  pinyin: string;
  meaning_id: string;
  meaning_en: string;
  tokens: CaptionToken[];
}

interface AdminVideoEditorProps {
  mode: "create" | "edit";
  initialVideo?: MandarinVideo;
  initialSections?: MandarinSection[];
  initialCaptions?: MandarinCaption[];
  prefill?: {
    requestId?: string | null;
    youtubeUrl?: string;
    title?: string;
    category?: string;
  };
}

const SAMPLE_SRT = `1
00:00:00,000 --> 00:00:05,000
你好！好久不见，你最近怎么样？

2
00:00:05,000 --> 00:00:10,000
我很好，谢谢！今天天气真不错。`;

const inputClass =
  "w-full px-3.5 py-2 text-sm rounded-2xl border-2 border-amber-200/70 dark:border-[#343B54] bg-[#FFFBF2] dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors";

const compactInputClass =
  "px-2.5 py-1.5 text-xs rounded-xl border-2 border-amber-200/70 dark:border-[#343B54] bg-white dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#FF5A5F] transition-colors";

const cardClass =
  "bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200/80 dark:border-[#3A415A] p-5 sm:p-6 space-y-5 shadow-sm";

export function AdminVideoEditor({
  mode,
  initialVideo,
  initialSections = [],
  initialCaptions = [],
  prefill,
}: AdminVideoEditorProps) {
  const router = useRouter();
  const toast = useToast();

  // Video metadata state
  const [title, setTitle] = useState(
    initialVideo?.title ?? prefill?.title ?? ""
  );
  const [slug, setSlug] = useState(
    initialVideo?.slug ?? (prefill?.title ? slugify(prefill.title) : "")
  );
  const [description, setDescription] = useState(initialVideo?.description ?? "");
  const [sourceType, setSourceType] = useState<VideoSourceType>(
    initialVideo?.source_type ?? "youtube"
  );
  const [videoUrl, setVideoUrl] = useState(
    initialVideo?.video_url ?? prefill?.youtubeUrl ?? ""
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialVideo?.thumbnail_url ?? ""
  );
  const [hskLevel, setHskLevel] = useState<HskLevel>(
    initialVideo?.hsk_level ?? 1
  );
  const [hskLevelMax, setHskLevelMax] = useState<HskLevel | null>(
    initialVideo?.hsk_level_max &&
      initialVideo.hsk_level_max > (initialVideo?.hsk_level ?? 1)
      ? initialVideo.hsk_level_max
      : null
  );
  const [category, setCategory] = useState(
    initialVideo?.category ?? prefill?.category ?? "Drama"
  );
  const [series, setSeries] = useState(initialVideo?.series ?? "");
  const [existingSeries, setExistingSeries] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/admin/videos")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!Array.isArray(json?.data)) return;
        const set = new Set<string>();
        for (const v of json.data as MandarinVideo[]) {
          const s = v.series?.trim();
          if (s) set.add(s);
        }
        setExistingSeries(Array.from(set).sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => {});
  }, []);
  const [durationSeconds, setDurationSeconds] = useState<string>(
    initialVideo?.duration_seconds ? String(initialVideo.duration_seconds) : ""
  );
  const [clipStart, setClipStart] = useState<number>(
    Number(initialVideo?.clip_start_seconds) || 0
  );
  const [clipEnd, setClipEnd] = useState<number | null>(
    initialVideo?.clip_end_seconds != null
      ? Number(initialVideo.clip_end_seconds)
      : null
  );
  const [sourceTotalDuration, setSourceTotalDuration] = useState<number | null>(
    initialVideo?.duration_seconds ?? null
  );
  const [isPublished, setIsPublished] = useState(
    initialVideo?.is_published ?? true
  );

  // Sections state
  const [sections, setSections] = useState<EditableSection[]>(() =>
    initialSections.length > 0
      ? initialSections.map((s) => ({
          tempId: s.id,
          title: s.title,
          start_time: Number(s.start_time),
          end_time: Number(s.end_time),
        }))
      : [
          {
            tempId: "sec-1",
            title: "Section 1",
            start_time: 0,
            end_time: 30,
          },
        ]
  );

  // Captions state
  const [captions, setCaptions] = useState<EditableCaption[]>(() =>
    initialCaptions.map((c) => ({
      tempId: c.id,
      sectionTempId: c.section_id ?? initialSections[0]?.id ?? "sec-1",
      start_time: Number(c.start_time),
      end_time: Number(c.end_time),
      hanzi: c.hanzi,
      pinyin: c.pinyin,
      meaning_id: c.meaning_id,
      meaning_en: c.meaning_en ?? "",
      tokens: Array.isArray(c.tokens) ? c.tokens : [],
    }))
  );

  const [srtInput, setSrtInput] = useState("");
  const [showManualSrtPaste, setShowManualSrtPaste] = useState(false);
  const [showWhisperSettings, setShowWhisperSettings] = useState(true);
  const [showSectionEditor, setShowSectionEditor] = useState(false);
  const [showCaptionEditor, setShowCaptionEditor] = useState(false);
  const [hanziFileName, setHanziFileName] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [expandedCaptionId, setExpandedCaptionId] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fetchingYtCaptions, setFetchingYtCaptions] = useState(false);
  const [whisperModel, setWhisperModel] = useState<
    "youtube-cc" | "base" | "small" | "medium" | "large-v3-turbo"
  >("large-v3-turbo");
  const [translationMode, setTranslationMode] = useState<
    "gemini" | "google" | "none"
  >("none");
  const [cardTranslateProvider, setCardTranslateProvider] = useState<
    "gemini" | "google"
  >("gemini");
  const [disableVad, setDisableVad] = useState(true);
  const [contextHint, setContextHint] = useState("");
  const [geminiUsage, setGeminiUsage] = useState<{
    model: string;
    promptTokens: number;
    outputTokens: number;
    totalTokens: number;
    correctedCount: number;
  } | null>(null);
  const [translatingId, setTranslatingId] = useState(false);
  const [generatingWhisperSrt, setGeneratingWhisperSrt] = useState(false);
  const [whisperProgress, setWhisperProgress] = useState<{
    stage: string;
    percent: number | null;
    message: string;
  } | null>(null);
  const [generatedSrt, setGeneratedSrt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setStatusMsg = (
    msg: { type: "success" | "error"; text: string } | null
  ) => {
    if (!msg) return;
    if (msg.type === "error") toast.error(msg.text);
    else toast.success(msg.text);
  };

  const youtubeIdPreview =
    sourceType === "youtube" ? extractYoutubeId(videoUrl) : null;

  const filteredCaptions = useMemo(() => {
    if (sectionFilter === "all") return captions;
    return captions.filter((c) => c.sectionTempId === sectionFilter);
  }, [captions, sectionFilter]);

  const translatedCount = useMemo(
    () =>
      captions.filter(
        (c) => c.meaning_id && c.meaning_id.trim() !== "" && c.meaning_id.trim() !== "-"
      ).length,
    [captions]
  );
  const hasHanziImported = captions.length > 0;
  const hasIdImported = translatedCount > 0;
  const hskAnalysis = useMemo(() => analyzeVideoHsk(captions), [captions]);
  const hskDisplayLabel = formatHskRangeLabel(hskLevel, hskLevelMax);

  const applySuggestedHsk = (
    caps: Array<{
      tokens: CaptionToken[];
      start_time?: number;
      end_time?: number;
    }>
  ) => {
    const analysis = analyzeVideoHsk(caps);
    const [minLvl, maxLvl] = analysis.suggestedRange;
    setHskLevel(minLvl);
    setHskLevelMax(maxLvl > minLvl ? maxLvl : null);
    return {
      analysis,
      label: formatHskRangeLabel(minLvl, maxLvl > minLvl ? maxLvl : null),
    };
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (mode === "create" && !slug) {
      setSlug(slugify(val));
    }
  };

  const handleMp4Upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingFile(true);
    setStatusMsg(null);
    const supabase = createClient();
    const ext = file.name.split(".").pop() || "mp4";
    const filePath = `${Date.now()}-${slugify(file.name.replace(/\.[^/.]+$/, ""))}.${ext}`;

    const { error } = await supabase.storage
      .from("mandarin-videos")
      .upload(filePath, file, { upsert: true });

    if (error) {
      setStatusMsg({
        type: "error",
        text: `Gagal upload MP4: ${error.message}`,
      });
      setUploadingFile(false);
      return;
    }

    const { data: pub } = supabase.storage
      .from("mandarin-videos")
      .getPublicUrl(filePath);

    setVideoUrl(pub.publicUrl);
    setStatusMsg({
      type: "success",
      text: "Video MP4 berhasil diupload ke Storage!",
    });
    setUploadingFile(false);
  };

  const processSrtText = (rawSrt: string, sourceFileName?: string) => {
    const parsed = parseSrtContent(rawSrt);
    if (parsed.length === 0) {
      setStatusMsg({
        type: "error",
        text: "Format SRT tidak terbaca. Pastikan ada timestamp format 00:00:00,000 --> 00:00:03,000.",
      });
      return;
    }

    const linesPerSection = 4;
    const nextSections: EditableSection[] = [];
    const mapped: EditableCaption[] = [];

    for (let i = 0; i < parsed.length; i += linesPerSection) {
      const chunk = parsed.slice(i, i + linesPerSection);
      const secIndex = nextSections.length + 1;
      const secTempId = `sec-srt-${Date.now()}-${secIndex}`;
      nextSections.push({
        tempId: secTempId,
        title: `Section ${secIndex}`,
        start_time: chunk[0].start_time,
        end_time: chunk[chunk.length - 1].end_time,
      });

      chunk.forEach((item, idx) => {
        mapped.push({
          tempId: `cap-${Date.now()}-${i + idx}`,
          sectionTempId: secTempId,
          start_time: item.start_time,
          end_time: item.end_time,
          hanzi: item.hanzi,
          pinyin: item.pinyin,
          meaning_id: item.meaning_id,
          meaning_en: item.meaning_en,
          tokens: item.tokens,
        });
      });
    }

    const { label: recommendedLabel } = applySuggestedHsk(mapped);
    setSections(nextSections);
    setCaptions(mapped);
    setSectionFilter("all");
    if (sourceFileName) setHanziFileName(sourceFileName);
    if (mapped.length > 0 && !durationSeconds) {
      const lastEnd = mapped[mapped.length - 1].end_time;
      setDurationSeconds(String(Math.ceil(lastEnd)));
    }
    setStatusMsg({
      type: "success",
      text: `SRT Hanzi berhasil di-import! ${mapped.length} kalimat, ${nextSections.length} section, & rekomendasi ${recommendedLabel}.`,
    });
  };

  const handleSrtFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      setSrtInput(content);
      processSrtText(content, file.name);
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleIndonesianSrtUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      const parsedTrans = parseTranslationSrt(content);
      if (parsedTrans.length === 0) {
        setStatusMsg({
          type: "error",
          text: "File SRT Bahasa Indonesia tidak terbaca.",
        });
        return;
      }

      setIdFileName(file.name);
      setCaptions((prev) =>
        prev.map((cap) => {
          const mid = (cap.start_time + cap.end_time) / 2;
          const matches = parsedTrans.filter(
            (t) =>
              (t.start_time <= mid && t.end_time >= mid) ||
              (t.start_time >= cap.start_time - 0.5 &&
                t.start_time <= cap.end_time - 0.3)
          );
          const mergedText = matches.map((m) => m.text).join(" ").trim();
          if (!mergedText) return cap;
          return { ...cap, meaning_id: mergedText, meaning_en: "" };
        })
      );

      setStatusMsg({
        type: "success",
        text: `SRT Indonesia "${file.name}" berhasil di-import (${parsedTrans.length} baris)!`,
      });
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleClearHanzi = () => {
    setHanziFileName(null);
    setIdFileName(null);
    setGeneratedSrt(null);
    setGeminiUsage(null);
    setSrtInput("");
    setCaptions([]);
    setSections([
      {
        tempId: "sec-1",
        title: "Section 1",
        start_time: 0,
        end_time: 30,
      },
    ]);
    setSectionFilter("all");
    setStatusMsg({
      type: "success",
      text: "Semua subtitle Mandarin & terjemahan dihapus.",
    });
  };

  const handleClearTranslations = () => {
    setIdFileName(null);
    setCaptions((prev) =>
      prev.map((c) => ({
        ...c,
        meaning_id: "",
        meaning_en: "",
      }))
    );
    setStatusMsg({
      type: "success",
      text: "Semua terjemahan dihapus. Silakan upload ulang SRT Indonesia.",
    });
  };

  const handleProcessSrt = () => {
    processSrtText(srtInput);
  };

  const handleFetchYouTubeCaptions = async () => {
    if (!youtubeIdPreview) {
      setStatusMsg({
        type: "error",
        text: "Masukkan link YouTube yang valid terlebih dahulu.",
      });
      return;
    }
    setFetchingYtCaptions(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/youtube-captions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtubeId: youtubeIdPreview,
          clipStart,
          clipEnd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: "error",
          text: json?.error || "Gagal mengambil subtitle dari YouTube.",
        });
        setFetchingYtCaptions(false);
        return;
      }

      setSections(json.sections ?? []);
      setCaptions(json.captions ?? []);
      setSectionFilter("all");
      if (Array.isArray(json.captions) && json.captions.length > 0) {
        applySuggestedHsk(json.captions);
      }
      setStatusMsg({
        type: "success",
        text: `Berhasil ambil ${json.captions?.length ?? 0} kalimat (track: ${json.trackUsed}) dan dibagi otomatis jadi ${json.sections?.length ?? 0} section!`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengambil subtitle dari YouTube.",
      });
    } finally {
      setFetchingYtCaptions(false);
    }
  };

  const formatSrtTime = (seconds: number): string => {
    const totalMs = Math.max(0, Math.round(seconds * 1000));
    const hrs = Math.floor(totalMs / 3_600_000);
    const mins = Math.floor((totalMs % 3_600_000) / 60_000);
    const secs = Math.floor((totalMs % 60_000) / 1000);
    const ms = totalMs % 1000;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };

  const buildSrtFromCurrentCaptions = (): string => {
    const valid = captions.filter((c) => c.hanzi.trim().length > 0);
    if (valid.length === 0) return generatedSrt ?? "";
    return (
      valid
        .map(
          (c, idx) =>
            `${idx + 1}\n${formatSrtTime(c.start_time)} --> ${formatSrtTime(
              c.end_time
            )}\n${c.hanzi.trim()}`
        )
        .join("\n\n") + "\n"
    );
  };

  const handleDownloadSrt = () => {
    const content = buildSrtFromCurrentCaptions();
    if (!content.trim()) {
      setStatusMsg({
        type: "error",
        text: "Belum ada subtitle Mandarin untuk di-download.",
      });
      return;
    }
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = slug.trim() || youtubeIdPreview || "mandarin-subtitle";
    a.href = url;
    a.download = `${baseName}-zh.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`File ${baseName}-zh.srt berhasil di-download!`);
  };

  const handleAutoTranslateIndonesian = async () => {
    if (captions.length === 0) {
      setStatusMsg({
        type: "error",
        text: "Import atau generate subtitle Mandarin terlebih dahulu.",
      });
      return;
    }
    setTranslatingId(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/translate-captions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: captions.map((c) => c.hanzi),
          title,
          context: contextHint,
          provider: cardTranslateProvider,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: "error",
          text: json?.error || "Gagal menerjemahkan ke Bahasa Indonesia.",
        });
        return;
      }

      const translations: string[] = Array.isArray(json.translations)
        ? json.translations
        : [];
      const correctedHanzi: string[] | null = Array.isArray(json.correctedHanzi)
        ? json.correctedHanzi
        : null;

      const updatedCaptions = captions.map((c, idx) => {
        const nextHanzi = correctedHanzi?.[idx]?.trim() || c.hanzi;
        const hanziChanged = nextHanzi !== c.hanzi;
        const annotated = hanziChanged ? segmentAndAnnotate(nextHanzi) : null;
        return {
          ...c,
          hanzi: nextHanzi,
          pinyin: annotated ? annotated.pinyin : c.pinyin,
          tokens: annotated ? annotated.tokens : c.tokens,
          meaning_id: translations[idx]?.trim() || c.meaning_id,
        };
      });

      setCaptions(updatedCaptions);
      if (correctedHanzi && json.correctedCount > 0) {
        applySuggestedHsk(updatedCaptions);
      }
      const isGemini = json.provider === "gemini";
      if (isGemini && json.usage) {
        setGeminiUsage({
          model: String(json.model ?? "gemini-flash-lite-latest"),
          promptTokens: Number(json.usage.promptTokens) || 0,
          outputTokens: Number(json.usage.outputTokens) || 0,
          totalTokens: Number(json.usage.totalTokens) || 0,
          correctedCount: Number(json.correctedCount) || 0,
        });
      }
      setIdFileName(
        isGemini
          ? `gemini-${json.model ?? "flash"}-id.srt`
          : "google-translate-id.srt"
      );
      setStatusMsg({
        type: "success",
        text: isGemini
          ? `Gemini (${json.model}) selesai! ${json.correctedCount ?? 0} typo Hanzi diperbaiki · ${Number(
              json.usage?.totalTokens ?? 0
            ).toLocaleString("id-ID")} token terpakai.`
          : `Berhasil menerjemahkan ${json.translatedCount ?? translations.length} kalimat (Google Translate). Tambahkan GEMINI_API_KEY di .env untuk mode AI Proofread + Konteks.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menerjemahkan ke Bahasa Indonesia.",
      });
    } finally {
      setTranslatingId(false);
    }
  };

  const handleDownloadIdSrt = () => {
    const valid = captions.filter(
      (c) => c.meaning_id && c.meaning_id.trim().length > 0 && c.meaning_id.trim() !== "-"
    );
    if (valid.length === 0) {
      setStatusMsg({
        type: "error",
        text: "Belum ada terjemahan Bahasa Indonesia untuk di-download.",
      });
      return;
    }
    const content =
      valid
        .map(
          (c, idx) =>
            `${idx + 1}\n${formatSrtTime(c.start_time)} --> ${formatSrtTime(
              c.end_time
            )}\n${c.meaning_id.trim()}`
        )
        .join("\n\n") + "\n";
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = slug.trim() || youtubeIdPreview || "mandarin-subtitle";
    a.href = url;
    a.download = `${baseName}-id.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`File ${baseName}-id.srt berhasil di-download!`);
  };

  const handleGenerateWhisperSrt = async () => {
    if (!youtubeIdPreview) {
      setStatusMsg({
        type: "error",
        text: "Masukkan link YouTube yang valid terlebih dahulu.",
      });
      return;
    }
    setGeneratingWhisperSrt(true);
    setWhisperProgress(
      whisperModel === "youtube-cc"
        ? {
            stage: "fetch_cc",
            percent: 0,
            message: "Memeriksa subtitle (CC) di YouTube...",
          }
        : {
            stage: "download_audio",
            percent: 0,
            message: "Memulai proses lokal...",
          }
    );
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/transcribe-youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtubeId: youtubeIdPreview,
          model: whisperModel,
          translationMode,
          translateId: translationMode !== "none",
          disableVad,
          title,
          context: contextHint,
          clipStart,
          clipEnd,
        }),
      });

      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || contentType.includes("application/json")) {
        const json = await res.json().catch(() => ({}));
        setStatusMsg({
          type: "error",
          text: json?.error || "Gagal generate SRT lokal dengan Whisper.",
        });
        return;
      }

      if (!res.body) {
        setStatusMsg({
          type: "error",
          text: "Stream progress tidak tersedia dari server.",
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finalData: {
        title?: string;
        model?: string;
        elapsedSeconds?: number;
        srt?: string;
        sections?: EditableSection[];
        captions?: EditableCaption[];
      } | null = null;
      let streamError: string | null = null;

      const processLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const ev = JSON.parse(trimmed);
          if (ev.type === "progress") {
            setWhisperProgress({
              stage: String(ev.stage ?? "working"),
              percent: typeof ev.percent === "number" ? ev.percent : null,
              message: String(ev.message ?? "Memproses..."),
            });
          } else if (ev.type === "done") {
            finalData = ev.data ?? null;
          } else if (ev.type === "error") {
            streamError = String(ev.error ?? "Transkripsi lokal gagal.");
          }
        } catch {
          // ignore non-JSON chunks
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nlIdx: number;
        while ((nlIdx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, nlIdx);
          buffer = buffer.slice(nlIdx + 1);
          processLine(line);
        }
      }
      if (buffer.trim()) {
        processLine(buffer);
      }

      if (streamError) {
        setStatusMsg({ type: "error", text: streamError });
        return;
      }

      if (!finalData) {
        setStatusMsg({
          type: "error",
          text: "Proses selesai tanpa hasil transkripsi.",
        });
        return;
      }

      const result = finalData as {
        title?: string;
        model?: string;
        elapsedSeconds?: number;
        srt?: string;
        translationProvider?: "gemini" | "google" | null;
        geminiModel?: string | null;
        correctedCount?: number;
        geminiUsage?: {
          promptTokens: number;
          outputTokens: number;
          totalTokens: number;
        } | null;
        sections?: EditableSection[];
        captions?: EditableCaption[];
      };

      const nextSections: EditableSection[] = result.sections ?? [];
      const nextCaptions: EditableCaption[] = result.captions ?? [];

      setSections(nextSections);
      setCaptions(nextCaptions);
      setSectionFilter("all");
      setGeneratedSrt(result.srt ?? null);
      if (result.srt) setSrtInput(result.srt);
      setHanziFileName(
        (result.model ?? whisperModel) === "youtube-cc"
          ? "youtube-cc.srt"
          : `whisper-${result.model ?? whisperModel}.srt`
      );
      const hasTranslated = nextCaptions.some(
        (c) => c.meaning_id && c.meaning_id.trim().length > 0
      );
      if (hasTranslated) {
        setIdFileName(
          result.translationProvider === "gemini"
            ? `gemini-${result.geminiModel ?? "flash"}-id.srt`
            : "google-translate-id.srt"
        );
      }
      if (result.translationProvider === "gemini" && result.geminiUsage) {
        setGeminiUsage({
          model: result.geminiModel ?? "gemini-flash-lite-latest",
          promptTokens: result.geminiUsage.promptTokens,
          outputTokens: result.geminiUsage.outputTokens,
          totalTokens: result.geminiUsage.totalTokens,
          correctedCount: result.correctedCount ?? 0,
        });
      }

      if (nextCaptions.length > 0) {
        applySuggestedHsk(nextCaptions);
        if (!durationSeconds) {
          const lastEnd = nextCaptions[nextCaptions.length - 1].end_time;
          setDurationSeconds(String(Math.ceil(lastEnd)));
        }
      }
      if (!title.trim() && result.title) {
        handleTitleChange(String(result.title));
      }

      setStatusMsg({
        type: "success",
        text:
          (result.model ?? whisperModel) === "youtube-cc"
            ? `CC YouTube berhasil diambil (${nextCaptions.length} kalimat, ${nextSections.length} section, ${result.elapsedSeconds}s)! Kamu juga bisa klik Download .SRT.`
            : `SRT Mandarin berhasil di-generate (${nextCaptions.length} kalimat, ${nextSections.length} section, model ${result.model}, ${result.elapsedSeconds}s)! Kamu juga bisa klik Download .SRT.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal generate SRT lokal dengan Whisper.",
      });
    } finally {
      setGeneratingWhisperSrt(false);
      setWhisperProgress(null);
    }
  };

  const handleAutoSplitSections = (linesPerSection = 4) => {
    if (captions.length === 0) return;
    const nextSections: EditableSection[] = [];
    const nextCaptions: EditableCaption[] = [];

    for (let i = 0; i < captions.length; i += linesPerSection) {
      const chunk = captions.slice(i, i + linesPerSection);
      const secIndex = nextSections.length + 1;
      const tempId = `sec-auto-${Date.now()}-${secIndex}`;
      const start = chunk[0].start_time;
      const end = chunk[chunk.length - 1].end_time;

      nextSections.push({
        tempId,
        title: `Section ${secIndex}`,
        start_time: start,
        end_time: end,
      });

      chunk.forEach((cap) => {
        nextCaptions.push({ ...cap, sectionTempId: tempId });
      });
    }

    setSections(nextSections);
    setCaptions(nextCaptions);
    setSectionFilter("all");
    setStatusMsg({
      type: "success",
      text: `Video dibagi otomatis menjadi ${nextSections.length} section.`,
    });
  };

  const addSection = () => {
    const lastEnd = sections[sections.length - 1]?.end_time ?? 0;
    setSections((prev) => [
      ...prev,
      {
        tempId: `sec-${Date.now()}`,
        title: `Section ${prev.length + 1}`,
        start_time: lastEnd,
        end_time: lastEnd + 20,
      },
    ]);
    toast.success("Section baru ditambahkan!");
  };

  const addCaptionRow = () => {
    const lastEnd = captions[captions.length - 1]?.end_time ?? 0;
    const targetSecId =
      sectionFilter !== "all" ? sectionFilter : sections[0]?.tempId ?? "sec-1";
    setCaptions((prev) => [
      ...prev,
      {
        tempId: `cap-${Date.now()}`,
        sectionTempId: targetSecId,
        start_time: lastEnd,
        end_time: lastEnd + 4,
        hanzi: "",
        pinyin: "",
        meaning_id: "",
        meaning_en: "",
        tokens: [],
      },
    ]);
    toast.success("Baris caption baru ditambahkan!");
  };

  const reprocessCaption = (tempId: string) => {
    setCaptions((prev) =>
      prev.map((c) => {
        if (c.tempId !== tempId) return c;
        const result = segmentAndAnnotate(c.hanzi);
        return {
          ...c,
          pinyin: result.pinyin,
          tokens: result.tokens,
        };
      })
    );
    toast.success("Pinyin, segmentasi kata & HSK diperbarui!");
  };

  const handleRefreshAllHsk = () => {
    if (captions.length === 0) return;
    const updated = captions.map((c) => {
      if (!c.hanzi.trim()) return c;
      const result = segmentAndAnnotate(c.hanzi);
      return {
        ...c,
        pinyin: result.pinyin,
        tokens: result.tokens,
      };
    });
    const { label: recommendedLabel } = applySuggestedHsk(updated);
    setCaptions(updated);
    toast.success(
      `Semua ${updated.length} baris caption di-refresh (kamus 11.470 kata) & level video: ${recommendedLabel}! Klik Simpan untuk menerapkan.`
    );
  };

  const updateTokenField = (
    captionTempId: string,
    tokenIdx: number,
    patch: Partial<CaptionToken>
  ) => {
    setCaptions((prev) =>
      prev.map((c) => {
        if (c.tempId !== captionTempId) return c;
        const nextTokens = c.tokens.map((t, idx) =>
          idx === tokenIdx ? { ...t, ...patch } : t
        );
        return { ...c, tokens: nextTokens };
      })
    );
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!title.trim() || !videoUrl.trim()) {
      setStatusMsg({
        type: "error",
        text: "Judul video dan URL/file video wajib diisi.",
      });
      return;
    }

    const ytId = sourceType === "youtube" ? extractYoutubeId(videoUrl) : null;
    if (sourceType === "youtube" && !ytId) {
      setStatusMsg({
        type: "error",
        text: "Link YouTube tidak valid. Contoh: https://www.youtube.com/watch?v=...",
      });
      return;
    }

    const effectiveEnd =
      clipEnd !== null
        ? clipEnd
        : sourceTotalDuration ?? (durationSeconds ? Number(durationSeconds) : null);

    if (
      effectiveEnd !== null &&
      effectiveEnd - clipStart > MAX_CLIP_DURATION_SECONDS
    ) {
      setStatusMsg({
        type: "error",
        text: "Durasi video melebihi 30 menit! Gunakan fitur Crop Video di bawah untuk memotong durasi maksimal 30 menit (1800 detik).",
      });
      return;
    }

    setSaving(true);

    const finalSlug = slug.trim() || slugify(title);
    const computedThumb =
      thumbnailUrl.trim() ||
      (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : null);

    const normalizedCaptions = captions
      .filter((c) => c.hanzi.trim().length > 0)
      .map((c) => {
        const annotated =
          c.tokens.length > 0
            ? { pinyin: c.pinyin, tokens: c.tokens }
            : segmentAndAnnotate(c.hanzi);
        return {
          ...c,
          pinyin: c.pinyin.trim() || annotated.pinyin,
          tokens: annotated.tokens,
        };
      });

    const computedDuration =
      clipEnd !== null
        ? Math.round(clipEnd - clipStart)
        : durationSeconds
        ? Number(durationSeconds)
        : sourceTotalDuration;

    const payload = {
      video: {
        title: title.trim(),
        slug: finalSlug,
        description: description.trim() || null,
        source_type: sourceType,
        video_url: videoUrl.trim(),
        youtube_id: ytId,
        thumbnail_url: computedThumb,
        hsk_level: hskLevel,
        hsk_level_max:
          hskLevelMax && hskLevelMax > hskLevel ? hskLevelMax : null,
        category: category.trim() || "Drama",
        series: series.trim() || null,
        duration_seconds: computedDuration ?? null,
        clip_start_seconds: clipStart,
        clip_end_seconds: clipEnd,
        is_published: isPublished,
      },
      sections,
      captions: normalizedCaptions,
      requestId: mode === "create" ? prefill?.requestId ?? null : null,
    };

    try {
      const endpoint =
        mode === "create"
          ? "/api/admin/videos"
          : `/api/admin/videos/${initialVideo?.id}`;
      const res = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: "error",
          text: json?.error || "Gagal menyimpan video.",
        });
        setSaving(false);
        return;
      }

      setSaving(false);
      toast.success(
        mode === "create"
          ? "Video & caption berhasil ditambahkan! 🎉"
          : "Perubahan video & caption berhasil disimpan! ✅"
      );
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan video.",
      });
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveAll}
      className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6"
    >
      {/* Sticky Top Action Bar */}
      <div className="sticky top-[72px] z-30 bg-[#FFFBF2]/95 dark:bg-[#1E2230]/95 backdrop-blur-md rounded-3xl border-2 border-amber-200/80 dark:border-[#3A415A] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Panel Admin
          </Link>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h1 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100">
              {mode === "create" ? "Tambah Video" : "Edit Video"}
            </h1>
            <HskBadge level={hskLevel} maxLevel={hskLevelMax} size="sm" />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-sm cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          {saving ? "Menyimpan..." : "Simpan"}
        </button>
      </div>

      {/* 1. Video Metadata & Source */}
      <section className={cardClass}>
        <div className="flex items-center gap-2.5 border-b-2 border-amber-100 dark:border-[#343B54] pb-3">
          <span className="w-7 h-7 shrink-0 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold flex items-center justify-center">
            1
          </span>
          <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
            Info Video
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Judul *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Contoh: Klip Drama — Pesan Kopi di Beijing"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Slug *
            </label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              placeholder="klip-drama-sapaan-kopi"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Level HSK *
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={hskLevel}
                  onChange={(e) => {
                    const nextMin = Number(e.target.value) as HskLevel;
                    setHskLevel(nextMin);
                    if (hskLevelMax !== null && hskLevelMax <= nextMin) {
                      setHskLevelMax(null);
                    }
                  }}
                  aria-label="HSK minimum"
                  className={inputClass}
                >
                  {([1, 2, 3, 4, 5, 6, 7] as HskLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {formatHskLevelLabel(lvl)}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-bold text-stone-400 shrink-0">
                  –
                </span>
                <select
                  value={hskLevelMax ?? ""}
                  onChange={(e) =>
                    setHskLevelMax(
                      e.target.value
                        ? (Number(e.target.value) as HskLevel)
                        : null
                    )
                  }
                  disabled={hskLevel >= 7}
                  aria-label="HSK maksimum (opsional)"
                  className={`${inputClass} disabled:opacity-50`}
                >
                  <option value="">Tunggal</option>
                  {([2, 3, 4, 5, 6, 7] as HskLevel[])
                    .filter((lvl) => lvl > hskLevel)
                    .map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {formatHskLevelLabel(lvl)}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                <option value="Drama">Drama</option>
                <option value="Animasi">Animasi</option>
                <option value="Film">Film</option>
                <option value="Vlog">Vlog</option>
                <option value="Variety">Variety</option>
                <option value="Podcast">Podcast</option>
                <option value="Klip Pendek">Klip Pendek</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Serial / Film{" "}
              <span className="font-normal text-stone-400">(opsional)</span>
            </label>
            <input
              type="text"
              list="existing-series-list"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="Contoh: Doraemon, Peppa Pig, Hidden Love..."
              className={inputClass}
            />
            {existingSeries.length > 0 && (
              <datalist id="existing-series-list">
                {existingSeries.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>

          {hskAnalysis.totalWordTokens > 0 && (
            <div className="md:col-span-2 rounded-2xl border-2 border-amber-200/70 dark:border-[#343B54] bg-[#FFFBF2] dark:bg-[#1D2130] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-stone-800 dark:text-stone-100">
                    Analisis HSK (berbasis frekuensi kata):
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-[#FF5A5F]">
                    Rekomendasi HSK {hskAnalysis.recommendedLevel}
                    {hskAnalysis.suggestedRange[0] !==
                      hskAnalysis.suggestedRange[1] && (
                      <span className="text-stone-500 dark:text-stone-400 font-semibold">
                        (range HSK {hskAnalysis.suggestedRange[0]}–
                        {hskAnalysis.suggestedRange[1]})
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    · {hskAnalysis.cumulativeCoverage[hskAnalysis.recommendedLevel]}%
                    ucapan masuk HSK 1–{hskAnalysis.recommendedLevel}
                  </span>
                </div>

                {(hskLevel !== hskAnalysis.suggestedRange[0] ||
                  (hskLevelMax ?? hskLevel) !==
                    hskAnalysis.suggestedRange[1]) && (
                  <button
                    type="button"
                    onClick={() => {
                      const [minLvl, maxLvl] = hskAnalysis.suggestedRange;
                      setHskLevel(minLvl);
                      setHskLevelMax(maxLvl > minLvl ? maxLvl : null);
                    }}
                    className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#FF5A5F] hover:bg-rose-500 text-white transition-colors cursor-pointer"
                  >
                    Pakai{" "}
                    {hskAnalysis.suggestedRange[0] !==
                    hskAnalysis.suggestedRange[1]
                      ? `HSK ${hskAnalysis.suggestedRange[0]}–${hskAnalysis.suggestedRange[1]}`
                      : `HSK ${hskAnalysis.suggestedRange[0]}`}
                  </button>
                )}
              </div>

              {/* Stacked frequency distribution bar */}
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-stone-200 dark:bg-stone-700">
                {(
                  [
                    { lvl: 1 as HskLevel, color: "bg-emerald-400" },
                    { lvl: 2 as HskLevel, color: "bg-teal-500" },
                    { lvl: 3 as HskLevel, color: "bg-amber-400" },
                    { lvl: 4 as HskLevel, color: "bg-orange-500" },
                    { lvl: 5 as HskLevel, color: "bg-rose-500" },
                    { lvl: 6 as HskLevel, color: "bg-rose-800" },
                  ] as const
                ).map(({ lvl, color }) => {
                  const pct = hskAnalysis.percentByLevel[lvl];
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={lvl}
                      style={{ width: `${pct}%` }}
                      className={`${color} h-full`}
                      title={`HSK ${lvl}: ${pct}% (${hskAnalysis.countsByLevel[lvl]} kata)`}
                    />
                  );
                })}
                {hskAnalysis.nonHskPercent > 0 && (
                  <div
                    style={{ width: `${hskAnalysis.nonHskPercent}%` }}
                    className="bg-stone-400 dark:bg-stone-500 h-full"
                    title={`Non-HSK: ${hskAnalysis.nonHskPercent}% (${hskAnalysis.nonHskCount} kata)`}
                  />
                )}
              </div>

              {/* Detailed breakdown pills & speech rate */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-300">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {([1, 2, 3, 4, 5, 6, 7] as HskLevel[]).map((lvl) => {
                    const pct = hskAnalysis.percentByLevel[lvl];
                    if (pct === 0 && hskAnalysis.countsByLevel[lvl] === 0) {
                      return null;
                    }
                    return (
                      <span key={lvl} className="tabular-nums">
                        <span className="font-bold">
                          {formatHskLevelLabel(lvl)}:
                        </span>{" "}
                        {pct}%
                      </span>
                    );
                  })}
                  {hskAnalysis.nonHskCount > 0 && (
                    <span className="tabular-nums text-stone-400">
                      <span className="font-bold">Non-HSK:</span>{" "}
                      {hskAnalysis.nonHskPercent}%
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 tabular-nums">
                  <span>
                    {hskAnalysis.totalWordTokens} token ({hskAnalysis.uniqueWordCount}{" "}
                    unik)
                  </span>
                  {hskAnalysis.charsPerSecond !== null && (
                    <span>
                      · {hskAnalysis.charsPerSecond} hanzi/dtk (
                      {hskAnalysis.speechPace === "slow"
                        ? "Pelan"
                        : hskAnalysis.speechPace === "normal"
                        ? "Sedang"
                        : "Cepat"}
                      )
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Deskripsi
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan singkat topik video..."
              className={inputClass}
            />
          </div>
        </div>

        {/* Source Type Selector */}
        <div className="space-y-3 pt-3 border-t-2 border-amber-100 dark:border-[#343B54]">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
            Sumber
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSourceType("youtube")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-extrabold border-2 cursor-pointer transition-all ${
                sourceType === "youtube"
                  ? "bg-[#FF5A5F] border-rose-700 text-white shadow-xs"
                  : "bg-[#FFFBF2] dark:bg-[#1D2130] border-amber-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300"
              }`}
            >
              <Youtube className="w-4 h-4" />
              YouTube
            </button>
            <button
              type="button"
              onClick={() => setSourceType("upload")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-extrabold border-2 cursor-pointer transition-all ${
                sourceType === "upload"
                  ? "bg-[#FF5A5F] border-rose-700 text-white shadow-xs"
                  : "bg-[#FFFBF2] dark:bg-[#1D2130] border-amber-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300"
              }`}
            >
              <Upload className="w-4 h-4" />
              Upload MP4
            </button>
          </div>

          {sourceType === "youtube" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2 space-y-1.5">
                <input
                  type="text"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={inputClass}
                />
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  ID terdeteksi:{" "}
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {youtubeIdPreview ?? "(belum valid)"}
                  </span>
                </p>
              </div>
              {youtubeIdPreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://img.youtube.com/vi/${youtubeIdPreview}/hqdefault.jpg`}
                  alt="YouTube thumbnail preview"
                  className="w-full aspect-video object-cover rounded-2xl border-2 border-amber-200 dark:border-[#343B54]"
                />
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-400 text-stone-950 border-b-4 border-amber-600 text-xs font-extrabold hover:bg-amber-300 cursor-pointer">
                  <FileUp className="w-4 h-4" />
                  {uploadingFile ? "Mengupload..." : "Pilih File MP4"}
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={handleMp4Upload}
                    disabled={uploadingFile}
                    className="hidden"
                  />
                </label>
                <span className="text-xs text-stone-400">
                  atau tempel URL MP4 langsung di bawah:
                </span>
              </div>
              <input
                type="text"
                required
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://.../mandarin-videos/clip.mp4"
                className={inputClass}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Thumbnail (opsional)
              </label>
              <input
                type="text"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Otomatis dari YouTube"
                className={`${inputClass} text-xs`}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Durasi (detik)
              </label>
              <input
                type="number"
                min={0}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                placeholder="45"
                className={`${inputClass} text-xs`}
              />
            </div>
            <div className="flex items-end pb-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#FF5A5F]"
                />
                Publikasikan
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Custom Video Cropper (Max 30 Minutes) */}
      <section className={cardClass}>
        <div className="flex items-center gap-2.5 border-b-2 border-amber-100 dark:border-[#343B54] pb-3">
          <span className="w-7 h-7 shrink-0 rounded-xl bg-amber-400 text-stone-950 text-xs font-extrabold flex items-center justify-center">
            <Scissors className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
              Crop Video (Maks. 30 Menit)
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Wajib crop jika durasi &gt; 30 menit.
            </p>
          </div>
        </div>

        <VideoCropper
          sourceType={sourceType}
          videoUrl={videoUrl}
          youtubeId={youtubeIdPreview}
          clipStart={clipStart}
          clipEnd={clipEnd}
          totalDuration={sourceTotalDuration}
          onTotalDurationDetected={(dur) => {
            setSourceTotalDuration(dur);
            if (!durationSeconds && dur <= MAX_CLIP_DURATION_SECONDS) {
              setDurationSeconds(String(dur));
            }
          }}
          onChangeCrop={(start, end) => {
            setClipStart(start);
            setClipEnd(end);
            if (end !== null) {
              setDurationSeconds(String(Math.round(end - start)));
            }
          }}
        />
      </section>

      {/* 3. Subtitle & Translation (.SRT) */}
      <section className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-stone-200 dark:border-[#343B54] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 shrink-0 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold flex items-center justify-center">
              2
            </span>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                Subtitle (.SRT)
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Auto-generate dari YouTube atau upload .SRT.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowManualSrtPaste((v) => !v)}
            className="text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            {showManualSrtPaste ? "Tutup Paste Manual" : "Paste Manual"}
          </button>
        </div>

        {/* Compact Auto-Generate Bar (YouTube only) */}
        {sourceType === "youtube" && (
          <div className="p-3.5 sm:p-4 rounded-2xl border-2 border-amber-200/80 dark:border-[#3A415A] bg-amber-50/40 dark:bg-[#1D2130] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-6 h-6 shrink-0 rounded-lg bg-amber-400 text-stone-950 flex items-center justify-center">
                  <Mic className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                  Auto-Generate dari YouTube
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200/80 dark:bg-[#262B3D] text-stone-600 dark:text-stone-300">
                  {whisperModel === "youtube-cc"
                    ? "YouTube CC (Instan)"
                    : whisperModel}{" "}
                  ·{" "}
                  {translationMode === "gemini"
                    ? "Gemini AI"
                    : translationMode === "google"
                    ? "Google"
                    : "Hanzi saja"}
                  {whisperModel !== "youtube-cc" &&
                    (disableVad ? " · BGM Ramai" : " · Suara Bersih")}
                </span>
                {(clipStart > 0 || clipEnd !== null) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/80 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-mono">
                    Crop {Math.floor(clipStart)}s–
                    {clipEnd !== null ? `${Math.floor(clipEnd)}s` : "akhir"}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowWhisperSettings((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-stone-200 dark:border-[#3A415A] bg-white dark:bg-[#262B3D] text-[11px] font-bold text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F] cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3 h-3" />
                {showWhisperSettings ? "Tutup Opsi" : "Opsi"}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={contextHint}
                onChange={(e) => setContextHint(e.target.value)}
                disabled={generatingWhisperSrt || translatingId}
                placeholder="Nama tokoh / konteks (opsional)"
                className={`${compactInputClass} flex-1 py-2`}
              />
              <button
                type="button"
                disabled={!youtubeIdPreview || generatingWhisperSrt}
                onClick={handleGenerateWhisperSrt}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-amber-400 text-stone-950 border-b-4 border-amber-600 text-xs font-extrabold hover:bg-amber-300 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {generatingWhisperSrt ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {whisperModel === "youtube-cc"
                      ? "Ambil CC YouTube"
                      : "Generate SRT"}
                  </>
                )}
              </button>
            </div>

            {showWhisperSettings && (
              <div className="pt-2 border-t border-amber-200/70 dark:border-[#343B54] flex flex-wrap items-center gap-2">
                <select
                  value={whisperModel}
                  onChange={(e) =>
                    setWhisperModel(
                      e.target.value as
                        | "youtube-cc"
                        | "base"
                        | "small"
                        | "medium"
                        | "large-v3-turbo"
                    )
                  }
                  disabled={generatingWhisperSrt}
                  aria-label="Pilih sumber atau model subtitle"
                  className={`${compactInputClass} font-bold`}
                >
                  <option value="youtube-cc">
                    YouTube CC: Ambil Subtitle Bawaan (Instan)
                  </option>
                  <option value="large-v3-turbo">Whisper: Large-v3-Turbo (Terbaik)</option>
                  <option value="medium">Whisper: Medium</option>
                  <option value="small">Whisper: Small (Ringan)</option>
                  <option value="base">Whisper: Base (Cepat)</option>
                </select>

                <select
                  value={translationMode}
                  onChange={(e) =>
                    setTranslationMode(
                      e.target.value as "gemini" | "google" | "none"
                    )
                  }
                  disabled={generatingWhisperSrt}
                  aria-label="Mode terjemahan otomatis"
                  className={`${compactInputClass} font-bold`}
                >
                  <option value="gemini">Terjemah: Gemini AI (Proofread + ID)</option>
                  <option value="google">Terjemah: Google Translate</option>
                  <option value="none">Tanpa Terjemah (Hanzi .SRT saja)</option>
                </select>

                {whisperModel !== "youtube-cc" && (
                  <select
                    value={disableVad ? "bgm" : "clean"}
                    onChange={(e) => setDisableVad(e.target.value === "bgm")}
                    disabled={generatingWhisperSrt}
                    aria-label="Mode Audio transkripsi"
                    className={`${compactInputClass} font-bold`}
                  >
                    <option value="bgm">Mode Audio: Kartun / Film (BGM Ramai)</option>
                    <option value="clean">Mode Audio: Podcast / Vlog (Suara Bersih)</option>
                  </select>
                )}
              </div>
            )}

            {geminiUsage && !generatingWhisperSrt && (
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  ✨ Gemini ({geminiUsage.model}):{" "}
                  <strong className="font-mono">
                    {geminiUsage.totalTokens.toLocaleString("id-ID")} token
                  </strong>{" "}
                  <span className="opacity-75 font-mono">
                    ({geminiUsage.promptTokens.toLocaleString("id-ID")} in ·{" "}
                    {geminiUsage.outputTokens.toLocaleString("id-ID")} out)
                  </span>{" "}
                  · {geminiUsage.correctedCount} typo diperbaiki
                </span>
                <a
                  href="https://aistudio.google.com/usage"
                  target="_blank"
                  rel="noreferrer"
                  className="font-extrabold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap"
                >
                  Cek Kuota ↗
                </a>
              </div>
            )}

            {generatingWhisperSrt && (
              <div className="p-3 rounded-xl bg-white/80 dark:bg-[#262B3D] border border-amber-200 dark:border-[#3A415A] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-stone-950">
                      {whisperProgress?.stage === "fetch_cc"
                        ? translationMode !== "none"
                          ? "1/2 Ambil CC YouTube"
                          : "Ambil CC YouTube"
                        : whisperProgress?.stage === "download_audio"
                        ? translationMode !== "none"
                          ? "1/5 Download Audio"
                          : "1/4 Download Audio"
                        : whisperProgress?.stage === "prepare_audio"
                        ? translationMode !== "none"
                          ? "2/5 Siapkan Audio"
                          : "2/4 Siapkan Audio"
                        : whisperProgress?.stage === "load_model"
                        ? translationMode !== "none"
                          ? "3/5 Model Whisper"
                          : "3/4 Model Whisper"
                        : whisperProgress?.stage === "transcribe"
                        ? translationMode !== "none"
                          ? "4/5 Transkripsi"
                          : "4/4 Transkripsi"
                        : whisperProgress?.stage === "translate_id"
                        ? whisperModel === "youtube-cc"
                          ? "2/2 Terjemahan ID"
                          : "5/5 Terjemahan ID"
                        : "Memproses"}
                    </span>
                    <span className="font-bold text-stone-700 dark:text-stone-200 truncate">
                      {whisperProgress?.message ??
                        "Sedang memproses di PC lokal..."}
                    </span>
                  </div>
                  {whisperProgress?.percent != null && (
                    <span className="shrink-0 font-mono font-extrabold text-[#FF5A5F]">
                      {Math.round(whisperProgress.percent)}%
                    </span>
                  )}
                </div>

                <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-[#1D2130] overflow-hidden">
                  {whisperProgress?.percent != null ? (
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF5A5F] transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.min(100, whisperProgress.percent))}%`,
                      }}
                    />
                  ) : (
                    <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-amber-400 to-[#FF5A5F] animate-pulse" />
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2 Clean Subtitle Status Cards (Single place for Upload & Download) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card A: SRT Chinese (Hanzi) */}
          <div
            className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-3.5 transition-colors ${
              hasHanziImported
                ? "bg-rose-50/40 dark:bg-rose-950/20 border-[#FF5A5F]/60"
                : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54]"
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  1. Mandarin (Hanzi)
                </span>
                {hasHanziImported ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FF5A5F] text-white whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" />
                    Siap
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 dark:bg-[#262B3D] text-stone-600 dark:text-stone-400 whitespace-nowrap">
                    Belum Ada
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                {hasHanziImported
                  ? `${captions.length} kalimat · ${sections.length} section · ${hskDisplayLabel}`
                  : "Upload .SRT atau klik Generate di atas."}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-xs font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 cursor-pointer transition-all whitespace-nowrap">
                <FileUp className="w-3.5 h-3.5 shrink-0" />
                {hasHanziImported ? "Ganti .SRT" : "Upload .SRT"}
                <input
                  type="file"
                  accept=".srt,.txt"
                  onChange={handleSrtFileUpload}
                  className="hidden"
                />
              </label>
              {hasHanziImported && (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    title="Download file .SRT Hanzi"
                    className="shrink-0 p-2.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearHanzi}
                    title="Hapus semua subtitle Mandarin & terjemahan"
                    className="shrink-0 p-2.5 rounded-2xl border-2 border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Card B: SRT Indonesian Translation */}
          <div
            className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-3.5 transition-colors ${
              hasIdImported
                ? "bg-rose-50/40 dark:bg-rose-950/20 border-[#FF5A5F]/60"
                : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54]"
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  2. Terjemahan Indonesia
                </span>
                {hasIdImported ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FF5A5F] text-white whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" />
                    Siap
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 dark:bg-[#262B3D] text-stone-600 dark:text-stone-400 whitespace-nowrap">
                    Belum Ada
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                {hasIdImported
                  ? `${translatedCount} / ${captions.length} kalimat terisi${
                      idFileName ? ` · ${idFileName}` : ""
                    }`
                  : hasHanziImported
                  ? "Terjemahkan otomatis atau upload .SRT."
                  : "Isi subtitle Mandarin dulu."}
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-stone-500 dark:text-stone-400">
                  Engine:
                </span>
                <div className="inline-flex items-center p-0.5 rounded-xl bg-stone-200/80 dark:bg-[#161925] border border-stone-300/60 dark:border-[#343B54]">
                  <button
                    type="button"
                    disabled={!hasHanziImported || translatingId}
                    onClick={() => setCardTranslateProvider("gemini")}
                    className={`px-2.5 py-0.5 rounded-lg font-extrabold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      cardTranslateProvider === "gemini"
                        ? "bg-amber-400 text-stone-950 shadow-xs"
                        : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                    }`}
                  >
                    Gemini AI
                  </button>
                  <button
                    type="button"
                    disabled={!hasHanziImported || translatingId}
                    onClick={() => setCardTranslateProvider("google")}
                    className={`px-2.5 py-0.5 rounded-lg font-extrabold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      cardTranslateProvider === "google"
                        ? "bg-amber-400 text-stone-950 shadow-xs"
                        : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                    }`}
                  >
                    Google Translate
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!hasHanziImported || translatingId}
                  onClick={handleAutoTranslateIndonesian}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-extrabold transition-all whitespace-nowrap ${
                    hasHanziImported
                      ? "bg-amber-400 text-stone-950 border-b-4 border-amber-600 hover:bg-amber-300 active:border-b-0 active:translate-y-0.5 cursor-pointer disabled:opacity-60"
                      : "bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-400 cursor-not-allowed opacity-60"
                  }`}
                >
                  {translatingId ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      Menerjemah...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      {cardTranslateProvider === "gemini"
                        ? "Terjemah (Gemini)"
                        : "Terjemah (Google)"}
                    </>
                  )}
                </button>

                <label
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-extrabold transition-all whitespace-nowrap ${
                    hasHanziImported
                      ? "bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 cursor-pointer"
                      : "bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-400 cursor-not-allowed opacity-60"
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5 shrink-0" />
                  {hasIdImported ? "Ganti .SRT" : "Upload .SRT"}
                  <input
                    type="file"
                    accept=".srt,.txt"
                    disabled={!hasHanziImported}
                    onChange={handleIndonesianSrtUpload}
                    className="hidden"
                  />
                </label>

                {hasIdImported && (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadIdSrt}
                      title="Download file .SRT Indonesia"
                      className="shrink-0 p-2.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleClearTranslations}
                      title="Hapus semua terjemahan"
                      className="shrink-0 p-2.5 rounded-2xl border-2 border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Optional Collapsible Manual SRT Paste */}
        {showManualSrtPaste && (
          <div className="pt-3 border-t border-stone-200 dark:border-[#343B54] space-y-3">
            <textarea
              rows={4}
              value={srtInput}
              onChange={(e) => setSrtInput(e.target.value)}
              placeholder="Tempel isi file .srt Hanzi di sini..."
              className={`${inputClass} font-mono text-xs`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleProcessSrt}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-xs font-extrabold hover:bg-rose-500 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Proses Teks SRT
              </button>
              <button
                type="button"
                onClick={() => setSrtInput(SAMPLE_SRT)}
                className="px-3 py-2 rounded-2xl border-2 border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
              >
                Isi Contoh SRT
              </button>
              {sourceType === "youtube" && youtubeIdPreview && (
                <button
                  type="button"
                  disabled={fetchingYtCaptions}
                  onClick={handleFetchYouTubeCaptions}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Youtube className="w-3.5 h-3.5 text-[#FF5A5F]" />
                  {fetchingYtCaptions ? "Mengambil..." : "Coba Ambil dari YouTube"}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4. User-Friendly Section Summary (with Optional Collapsible Editor) */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 shrink-0 rounded-xl bg-stone-200 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 text-xs font-extrabold flex items-center justify-center">
              <ListVideo className="w-4 h-4 text-[#FF5A5F]" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                Section{" "}
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F]">
                  {sections.length} section
                </span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Otomatis 4 kalimat per section.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {captions.length > 0 && (
              <button
                type="button"
                onClick={() => handleAutoSplitSections(4)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-xs font-bold hover:border-[#FF5A5F] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#FF5A5F]" />
                Bagi Ulang
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSectionEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showSectionEditor ? "Tutup Edit Manual" : "Edit Manual"}
            </button>
          </div>
        </div>

        {/* Compact Horizontal Preview Strip */}
        {!showSectionEditor ? (
          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
            {sections.map((sec) => (
              <div
                key={sec.tempId}
                className="shrink-0 px-3 py-2 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-700 dark:text-stone-200"
              >
                <span>{sec.title}</span>
                <span className="ml-1.5 text-[10px] text-stone-400 font-mono">
                  {Math.floor(sec.start_time)}s–{Math.floor(sec.end_time)}s
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-[#343B54]">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Section
              </button>
            </div>
            <div className="rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] p-3 max-h-[260px] overflow-y-auto space-y-2">
              {sections.map((sec, idx) => (
                <div
                  key={sec.tempId}
                  className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-[#262B3D] p-2.5 rounded-2xl border border-stone-200 dark:border-[#3A415A]"
                >
                  <span className="col-span-1 text-xs font-extrabold text-[#FF5A5F] text-center">
                    #{idx + 1}
                  </span>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((s) =>
                          s.tempId === sec.tempId
                            ? { ...s, title: e.target.value }
                            : s
                        )
                      )
                    }
                    placeholder="Judul section"
                    className={`col-span-5 ${compactInputClass}`}
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={sec.start_time}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((s) =>
                          s.tempId === sec.tempId
                            ? { ...s, start_time: Number(e.target.value) }
                            : s
                        )
                      )
                    }
                    title="Mulai (detik)"
                    className={`col-span-2 ${compactInputClass}`}
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={sec.end_time}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((s) =>
                          s.tempId === sec.tempId
                            ? { ...s, end_time: Number(e.target.value) }
                            : s
                        )
                      )
                    }
                    title="Selesai (detik)"
                    className={`col-span-3 ${compactInputClass}`}
                  />
                  <button
                    type="button"
                    disabled={sections.length <= 1}
                    onClick={() =>
                      setSections((prev) =>
                        prev.filter((s) => s.tempId !== sec.tempId)
                      )
                    }
                    className="col-span-1 p-1.5 text-stone-400 hover:text-[#FF5A5F] disabled:opacity-30 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. User-Friendly Caption Preview (with Optional Collapsible Editor) */}
      <section className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 shrink-0 rounded-xl bg-stone-200 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 text-xs font-extrabold flex items-center justify-center">
              <MessageSquareText className="w-4 h-4 text-[#FF5A5F]" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                Caption{" "}
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F]">
                  {captions.length} baris
                </span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Otomatis dari SRT, edit manual jika perlu.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {captions.length > 0 && (
              <button
                type="button"
                onClick={handleRefreshAllHsk}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold hover:bg-rose-500 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh HSK &amp; Pinyin
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCaptionEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showCaptionEditor ? "Tutup Edit Manual" : "Edit Manual"}
            </button>
          </div>
        </div>

        {captions.length === 0 ? (
          <div className="p-6 text-center text-xs font-medium text-stone-400 border-2 border-dashed border-stone-200 dark:border-[#343B54] rounded-2xl">
            Belum ada caption. Upload atau generate <strong>.SRT</strong> di atas.
          </div>
        ) : !showCaptionEditor ? (
          /* Clean Read-Only Preview List (compact, scrollable) */
          <div className="rounded-2xl border border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] divide-y divide-stone-200/70 dark:divide-[#343B54] max-h-[260px] overflow-y-auto">
            {captions.slice(0, 15).map((cap, idx) => (
              <div key={cap.tempId} className="px-4 py-2.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono font-bold text-[#FF5A5F]">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100 hanzi-font">
                      {cap.hanzi}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {cap.pinyin}
                  </p>
                  {cap.meaning_id && cap.meaning_id !== "-" && (
                    <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      {cap.meaning_id}
                    </p>
                  )}
                </div>
                <span className="text-[10px] font-mono text-stone-400 shrink-0">
                  {Math.floor(cap.start_time)}s–{Math.floor(cap.end_time)}s
                </span>
              </div>
            ))}
            {captions.length > 15 && (
              <div className="px-4 py-2.5 text-center text-xs font-bold text-stone-400">
                + {captions.length - 15} baris lainnya siap disimpan
              </div>
            )}
          </div>
        ) : (
          /* Full Manual Editor (only when user clicks "Edit Manual") */
          <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-[#343B54]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {sections.length > 1 ? (
                <select
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                  className={`${compactInputClass} font-bold`}
                >
                  <option value="all">Semua Section ({captions.length})</option>
                  {sections.map((s) => (
                    <option key={s.tempId} value={s.tempId}>
                      {s.title}
                    </option>
                  ))}
                </select>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={addCaptionRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Baris
              </button>
            </div>

            <div className="rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-[#F8F7F5] dark:bg-[#1D2130] p-3 max-h-[480px] overflow-y-auto space-y-3">
              {filteredCaptions.map((cap, idx) => {
                const isExpanded = expandedCaptionId === cap.tempId;
                return (
                  <div
                    key={cap.tempId}
                    className="rounded-2xl border border-stone-200 dark:border-[#3A415A] bg-white dark:bg-[#262B3D] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-[#FF5A5F]">
                          #{idx + 1}
                        </span>
                        <select
                          value={cap.sectionTempId}
                          onChange={(e) =>
                            setCaptions((prev) =>
                              prev.map((c) =>
                                c.tempId === cap.tempId
                                  ? { ...c, sectionTempId: e.target.value }
                                  : c
                              )
                            )
                          }
                          className={compactInputClass}
                        >
                          {sections.map((s) => (
                            <option key={s.tempId} value={s.tempId}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.1"
                          value={cap.start_time}
                          onChange={(e) =>
                            setCaptions((prev) =>
                              prev.map((c) =>
                                c.tempId === cap.tempId
                                  ? { ...c, start_time: Number(e.target.value) }
                                  : c
                              )
                            )
                          }
                          className={`w-20 ${compactInputClass}`}
                          title="Mulai (detik)"
                        />
                        <span className="text-xs text-stone-400">–</span>
                        <input
                          type="number"
                          step="0.1"
                          value={cap.end_time}
                          onChange={(e) =>
                            setCaptions((prev) =>
                              prev.map((c) =>
                                c.tempId === cap.tempId
                                  ? { ...c, end_time: Number(e.target.value) }
                                  : c
                              )
                            )
                          }
                          className={`w-20 ${compactInputClass}`}
                          title="Selesai (detik)"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => reprocessCaption(cap.tempId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3 text-[#FF5A5F]" />
                          Auto-Pinyin
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCaptionId(isExpanded ? null : cap.tempId)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
                        >
                          Token ({cap.tokens.filter((t) => !t.is_punctuation).length})
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCaptions((prev) =>
                              prev.filter((c) => c.tempId !== cap.tempId)
                            )
                          }
                          className="p-1.5 text-stone-400 hover:text-[#FF5A5F] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={cap.hanzi}
                        onChange={(e) =>
                          setCaptions((prev) =>
                            prev.map((c) =>
                              c.tempId === cap.tempId
                                ? { ...c, hanzi: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Hanzi"
                        className={`${compactInputClass} text-sm hanzi-font font-bold`}
                      />
                      <input
                        type="text"
                        value={cap.pinyin}
                        onChange={(e) =>
                          setCaptions((prev) =>
                            prev.map((c) =>
                              c.tempId === cap.tempId
                                ? { ...c, pinyin: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Pinyin"
                        className={compactInputClass}
                      />
                      <input
                        type="text"
                        value={cap.meaning_id}
                        onChange={(e) =>
                          setCaptions((prev) =>
                            prev.map((c) =>
                              c.tempId === cap.tempId
                                ? { ...c, meaning_id: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Arti Bahasa Indonesia"
                        className={`md:col-span-2 ${compactInputClass}`}
                      />
                    </div>

                    {isExpanded && cap.tokens.length > 0 && (
                      <div className="pt-3 border-t border-stone-200 dark:border-[#343B54] space-y-2">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                          Detail Kata &amp; HSK
                        </div>
                        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                          {cap.tokens.map((tok, tIdx) => {
                            if (tok.is_punctuation) return null;
                            return (
                              <div
                                key={tIdx}
                                className="grid grid-cols-12 gap-2 items-center bg-[#F8F7F5] dark:bg-[#1D2130] p-2 rounded-xl border border-stone-200 dark:border-[#343B54]"
                              >
                                <div className="col-span-2 flex items-center gap-1.5">
                                  <span className="font-extrabold text-stone-900 dark:text-stone-100 hanzi-font text-base">
                                    {tok.text}
                                  </span>
                                  <HskBadge level={tok.hsk_level} size="xs" />
                                </div>
                                <input
                                  type="text"
                                  value={tok.pinyin}
                                  onChange={(e) =>
                                    updateTokenField(cap.tempId, tIdx, {
                                      pinyin: e.target.value,
                                    })
                                  }
                                  placeholder="Pinyin"
                                  className={`col-span-2 ${compactInputClass}`}
                                />
                                <input
                                  type="text"
                                  value={tok.meaning_id}
                                  onChange={(e) =>
                                    updateTokenField(cap.tempId, tIdx, {
                                      meaning_id: e.target.value,
                                    })
                                  }
                                  placeholder="Arti Bahasa Indonesia"
                                  className={`col-span-6 ${compactInputClass}`}
                                />
                                <select
                                  value={tok.hsk_level ?? ""}
                                  onChange={(e) =>
                                    updateTokenField(cap.tempId, tIdx, {
                                      hsk_level: e.target.value
                                        ? (Number(e.target.value) as HskLevel)
                                        : null,
                                    })
                                  }
                                  className={`col-span-2 ${compactInputClass}`}
                                >
                                  <option value="">Non-HSK</option>
                                  {([1, 2, 3, 4, 5, 6, 7] as HskLevel[]).map((l) => (
                                    <option key={l} value={l}>
                                      {formatHskLevelLabel(l)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </form>
  );
}
