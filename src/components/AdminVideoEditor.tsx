"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileUp,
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
  estimateVideoHskLevel,
  extractYoutubeId,
  parseSrtContent,
  parseTranslationSrt,
  segmentAndAnnotate,
  slugify,
} from "@/lib/mandarin/processor";
import type {
  CaptionToken,
  HskLevel,
  MandarinCaption,
  MandarinSection,
  MandarinVideo,
  VideoSourceType,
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
  const [category, setCategory] = useState(
    initialVideo?.category ?? prefill?.category ?? "Drama"
  );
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
  const [showSectionEditor, setShowSectionEditor] = useState(false);
  const [showCaptionEditor, setShowCaptionEditor] = useState(false);
  const [hanziFileName, setHanziFileName] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [expandedCaptionId, setExpandedCaptionId] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fetchingYtCaptions, setFetchingYtCaptions] = useState(false);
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

    const recommendedHsk = estimateVideoHskLevel(mapped);
    setHskLevel(recommendedHsk);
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
      text: `SRT Hanzi berhasil di-import! ${mapped.length} kalimat, ${nextSections.length} section, & rekomendasi HSK ${recommendedHsk}.`,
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
        setHskLevel(estimateVideoHskLevel(json.captions));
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
    const recommendedHsk = estimateVideoHskLevel(updated);
    setCaptions(updated);
    setHskLevel(recommendedHsk);
    toast.success(
      `Semua ${updated.length} baris caption di-refresh (kamus 11.470 kata) & level video: HSK ${recommendedHsk}! Klik Simpan untuk menerapkan.`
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
        text: "Durasi video melebihi 15 menit! Gunakan fitur Crop Video di bawah untuk memotong durasi maksimal 15 menit (900 detik).",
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
        category: category.trim() || "Drama",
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
            Kembali ke Panel Admin
          </Link>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h1 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-100">
              {mode === "create" ? "Tambah Video Baru 🎬" : "Edit Video & Caption ✏️"}
            </h1>
            <HskBadge level={hskLevel} size="sm" />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-sm cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <Save className="w-4 h-4" />
          {saving ? "Menyimpan..." : "Simpan Video & Caption"}
        </button>
      </div>

      {/* 1. Video Metadata & Source */}
      <section className={cardClass}>
        <div className="flex items-center gap-2.5 border-b-2 border-amber-100 dark:border-[#343B54] pb-3">
          <span className="w-7 h-7 shrink-0 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold flex items-center justify-center">
            1
          </span>
          <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
            Informasi &amp; Sumber Video
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Judul Video *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Contoh: Klip Drama — Sapaan & Memesan Kopi di Beijing"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Slug URL *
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Level HSK Video *
              </label>
              <select
                value={hskLevel}
                onChange={(e) => setHskLevel(Number(e.target.value) as HskLevel)}
                className={inputClass}
              >
                {[1, 2, 3, 4, 5, 6].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    HSK {lvl}
                  </option>
                ))}
              </select>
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
                <option value="Vlog">Vlog</option>
                <option value="Variety">Variety</option>
                <option value="Podcast">Podcast</option>
                <option value="Klip Pendek">Klip Pendek</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
              Deskripsi Singkat
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan topik dan kosakata yang dipelajari di video ini..."
              className={inputClass}
            />
          </div>
        </div>

        {/* Source Type Selector */}
        <div className="space-y-3 pt-3 border-t-2 border-amber-100 dark:border-[#343B54]">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
            Sumber Video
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
              Link YouTube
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
              Upload MP4 / Direct URL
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
                Thumbnail URL (opsional)
              </label>
              <input
                type="text"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Otomatis dari YouTube jika kosong"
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
                Publikasikan ke Beranda User
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Custom Video Cropper (Max 15 Minutes) */}
      <section className={cardClass}>
        <div className="flex items-center gap-2.5 border-b-2 border-amber-100 dark:border-[#343B54] pb-3">
          <span className="w-7 h-7 shrink-0 rounded-xl bg-amber-400 text-stone-950 text-xs font-extrabold flex items-center justify-center">
            <Scissors className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
              Crop / Potong Video (Maksimal 15 Menit)
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Video &gt; 15 menit wajib di-crop terlebih dahulu sebelum disimpan.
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

      {/* 3. Import Subtitle (.SRT) with Clear Status Cards */}
      <section className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-stone-200 dark:border-[#343B54] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 shrink-0 rounded-xl bg-[#FF5A5F] text-white text-xs font-extrabold flex items-center justify-center">
              2
            </span>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                Import Subtitle (.SRT)
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Upload file .SRT Hanzi lalu .SRT Indonesia — Pinyin, HSK 1–6, dan pembagian Section langsung diproses otomatis!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowManualSrtPaste((v) => !v)}
            className="text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] cursor-pointer self-start sm:self-auto"
          >
            {showManualSrtPaste ? "Tutup Paste Manual" : "Atau tempel teks SRT manual"}
          </button>
        </div>

        {/* 2 Clear Subtitle Status Cards (Hanzi + Indonesia) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card A: SRT Chinese (Hanzi) */}
          <div
            className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-4 transition-colors ${
              hasHanziImported
                ? "bg-rose-50/40 dark:bg-rose-950/20 border-[#FF5A5F]/60"
                : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54]"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  1. Subtitle Mandarin (Hanzi)
                </span>
                {hasHanziImported ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FF5A5F] text-white">
                    <CheckCircle2 className="w-3 h-3" />
                    Sudah Di-import
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 dark:bg-[#262B3D] text-stone-600 dark:text-stone-400">
                    Belum Ada
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {hasHanziImported
                  ? `${captions.length} kalimat terdeteksi · ${sections.length} section · Rekomendasi HSK ${hskLevel}${
                      hanziFileName ? ` (${hanziFileName})` : ""
                    }`
                  : "Upload file Chinese (Simplified).srt — otomatis isi Pinyin, HSK, & bagi Section."}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <label className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-xs font-extrabold hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 cursor-pointer transition-all">
                <FileUp className="w-4 h-4" />
                {hasHanziImported ? "Import Ulang .SRT Hanzi" : "Upload .SRT Hanzi"}
                <input
                  type="file"
                  accept=".srt,.txt"
                  onChange={handleSrtFileUpload}
                  className="hidden"
                />
              </label>
              {hasHanziImported && (
                <button
                  type="button"
                  onClick={handleRefreshAllHsk}
                  title="Refresh ulang Pinyin & HSK semua kata"
                  className="p-2.5 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Card B: SRT Indonesian Translation */}
          <div
            className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-4 transition-colors ${
              hasIdImported
                ? "bg-rose-50/40 dark:bg-rose-950/20 border-[#FF5A5F]/60"
                : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54]"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                  2. Terjemahan Indonesia
                </span>
                {hasIdImported ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FF5A5F] text-white">
                    <CheckCircle2 className="w-3 h-3" />
                    Sudah Di-import
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 dark:bg-[#262B3D] text-stone-600 dark:text-stone-400">
                    Belum Ada
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {hasIdImported
                  ? `${translatedCount} / ${captions.length} kalimat sudah punya terjemahan Indonesia${
                      idFileName ? ` (${idFileName})` : ""
                    }`
                  : hasHanziImported
                  ? "Upload Indonesian.srt untuk mencocokkan terjemahan kalimat secara otomatis."
                  : "Upload .SRT Hanzi terlebih dahulu sebelum meng-upload terjemahan Indonesia."}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition-all ${
                  hasHanziImported
                    ? "bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 cursor-pointer"
                    : "bg-stone-100 dark:bg-[#1D2130] border-2 border-stone-200 dark:border-[#343B54] text-stone-400 cursor-not-allowed opacity-60"
                }`}
              >
                <FileUp className="w-4 h-4" />
                {hasIdImported
                  ? "Import Ulang .SRT Indonesia"
                  : "Upload .SRT Indonesia"}
                <input
                  type="file"
                  accept=".srt,.txt"
                  disabled={!hasHanziImported}
                  onChange={handleIndonesianSrtUpload}
                  className="hidden"
                />
              </label>

              {hasIdImported && (
                <button
                  type="button"
                  onClick={handleClearTranslations}
                  title="Hapus semua terjemahan"
                  className="p-2.5 rounded-2xl border-2 border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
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
                Pembagian Section Otomatis{" "}
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F]">
                  {sections.length} section
                </span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Dibagi otomatis saat import SRT (4 kalimat/section). Tidak perlu diedit manual kecuali mau custom.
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
                Auto-Bagi Ulang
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
                Preview Caption &amp; Kosakata{" "}
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#FF5A5F]">
                  {captions.length} baris
                </span>
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Hasil otomatis dari SRT siap langsung disimpan. Buka editor manual hanya jika perlu perbaikan.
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
            Belum ada caption — cukup upload file <strong>.SRT Hanzi</strong> di kartu Import Subtitle di atas.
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
                          Edit Detail Kata &amp; Klasifikasi HSK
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
                                  {[1, 2, 3, 4, 5, 6].map((l) => (
                                    <option key={l} value={l}>
                                      HSK {l}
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
