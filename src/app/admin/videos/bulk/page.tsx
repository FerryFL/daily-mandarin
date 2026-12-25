"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CopyPlus,
  Layers,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  Youtube,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { extractYoutubeId, slugify } from "@/lib/mandarin/processor";
import type { MandarinVideo, VideoSourceType } from "@/types/mandarin";

interface BulkRow {
  tempId: string;
  title: string;
  slug: string;
  slugEdited: boolean;
  category: string;
  series: string;
  source_type: VideoSourceType;
  video_url: string;
}

const CATEGORIES = [
  "Drama",
  "Animasi",
  "Film",
  "Vlog",
  "Variety",
  "Podcast",
  "Klip Pendek",
];

const inputClass =
  "w-full px-3.5 py-2 text-sm rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-stone-50/70 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors";

let rowSeq = 1;
function createEmptyRow(defaults?: {
  category?: string;
  series?: string;
  source_type?: VideoSourceType;
}): BulkRow {
  return {
    tempId: `bulk-${Date.now()}-${rowSeq++}`,
    title: "",
    slug: "",
    slugEdited: false,
    category: defaults?.category ?? "Drama",
    series: defaults?.series ?? "",
    source_type: defaults?.source_type ?? "youtube",
    video_url: "",
  };
}

export default function AdminBulkVideosPage() {
  const router = useRouter();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const toast = useToast();

  const [rows, setRows] = useState<BulkRow[]>(() => [
    createEmptyRow(),
    createEmptyRow(),
    createEmptyRow(),
  ]);
  const [existingSeries, setExistingSeries] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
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
  }, [isAdmin]);

  const updateRow = (
    tempId: string,
    updater: (row: BulkRow) => BulkRow
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? updater(row) : row))
    );
  };

  const handleAddRow = (count = 1) => {
    setRows((prev) => {
      const last = prev[prev.length - 1];
      const defaults = last
        ? {
            category: last.category,
            series: last.series,
            source_type: last.source_type,
          }
        : undefined;
      const additions = Array.from({ length: count }, () =>
        createEmptyRow(defaults)
      );
      return [...prev, ...additions];
    });
  };

  const handleDuplicateMeta = (index: number) => {
    setRows((prev) => {
      const src = prev[index];
      const next = createEmptyRow({
        category: src.category,
        series: src.series,
        source_type: src.source_type,
      });
      return [...prev.slice(0, index + 1), next, ...prev.slice(index + 1)];
    });
  };

  const handleRemoveRow = (tempId: string) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((r) => r.tempId !== tempId);
    });
  };

  const nonEmptyRows = rows.filter(
    (r) => r.title.trim() || r.slug.trim() || r.video_url.trim()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (nonEmptyRows.length === 0) {
      setErrorMsg("Isi minimal 1 section video terlebih dahulu.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/videos/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: nonEmptyRows.map((r) => ({
            title: r.title.trim(),
            slug: (r.slug.trim() || slugify(r.title)).trim(),
            category: r.category,
            series: r.series.trim() || null,
            source_type: r.source_type,
            video_url: r.video_url.trim(),
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Gagal menyimpan video bulk.");
        return;
      }

      toast.success(
        `${json.count} video berhasil ditambahkan sebagai Draft!`
      );
      router.push("/admin");
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-8 w-56 bg-stone-200 dark:bg-[#262B3D] rounded-2xl animate-pulse" />
        <div className="h-56 bg-white dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border-2 border-amber-200 dark:border-amber-800">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Khusus Admin
        </h1>
        <Link
          href="/admin"
          className="inline-flex items-center px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500"
        >
          Kembali ke Panel Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Panel Admin
          </Link>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
            <Layers className="w-6 h-6 text-[#FF5A5F]" />
            <span>Add Bulk Video</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            Tambah banyak video sekaligus. Semua video otomatis disimpan sebagai{" "}
            <strong className="text-stone-700 dark:text-stone-200">Draft</strong>{" "}
            (belum dipublish).
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleAddRow(1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            +1 Section
          </button>
          <button
            type="button"
            onClick={() => handleAddRow(5)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            +5 Section
          </button>
        </div>
      </div>

      {/* Autocomplete datalist for existing Series / Film */}
      <datalist id="bulk-existing-series">
        {existingSeries.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-200 dark:border-rose-800 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {rows.map((row, idx) => {
          const ytId =
            row.source_type === "youtube"
              ? extractYoutubeId(row.video_url)
              : null;

          return (
            <section
              key={row.tempId}
              className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 space-y-4 shadow-xs"
            >
              {/* Section Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-[#343B54]">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-[#FF5A5F]/10 text-[#FF5A5F] text-xs font-extrabold tabular-nums">
                    Video #{idx + 1}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-stone-100 dark:bg-[#1D2130] text-stone-500 dark:text-stone-400 text-[10px] font-bold">
                    Draft
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDuplicateMeta(idx)}
                    title="Tambah section baru di bawah dengan Kategori & Serial sama"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#1D2130] transition-colors cursor-pointer"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Tambah Serupa</span>
                  </button>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.tempId)}
                      title="Hapus section ini"
                      className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* 5 Simple Fields: Judul, Slug, Kategori, Serial/Film, Sumber */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* 1. Judul */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    Judul
                  </label>
                  <input
                    type="text"
                    value={row.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      updateRow(row.tempId, (r) => ({
                        ...r,
                        title: nextTitle,
                        slug: r.slugEdited ? r.slug : slugify(nextTitle),
                      }));
                    }}
                    placeholder="Contoh: Hidden Love Ep 1 - Pertemuan Pertama"
                    className={inputClass}
                  />
                </div>

                {/* 2. Slug */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    Slug
                  </label>
                  <input
                    type="text"
                    value={row.slug}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateRow(row.tempId, (r) => ({
                        ...r,
                        slug: val,
                        slugEdited: val.trim().length > 0,
                      }));
                    }}
                    placeholder="hidden-love-ep-1"
                    className={inputClass}
                  />
                </div>

                {/* 3. Kategori */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    Kategori
                  </label>
                  <select
                    value={row.category}
                    onChange={(e) =>
                      updateRow(row.tempId, (r) => ({
                        ...r,
                        category: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Serial / Film */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    Serial / Film{" "}
                    <span className="font-normal text-stone-400">
                      (opsional)
                    </span>
                  </label>
                  <input
                    type="text"
                    list="bulk-existing-series"
                    value={row.series}
                    onChange={(e) =>
                      updateRow(row.tempId, (r) => ({
                        ...r,
                        series: e.target.value,
                      }))
                    }
                    placeholder="Contoh: Hidden Love"
                    className={inputClass}
                  />
                </div>

                {/* 5. Sumber */}
                <div className="md:col-span-2 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                      Sumber
                    </label>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(row.tempId, (r) => ({
                            ...r,
                            source_type: "youtube",
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                          row.source_type === "youtube"
                            ? "bg-[#FF5A5F] border-rose-700 text-white"
                            : "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300"
                        }`}
                      >
                        <Youtube className="w-3.5 h-3.5" />
                        YouTube
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(row.tempId, (r) => ({
                            ...r,
                            source_type: "upload",
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                          row.source_type === "upload"
                            ? "bg-[#FF5A5F] border-rose-700 text-white"
                            : "bg-stone-100 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300"
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        MP4 URL
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={row.video_url}
                      onChange={(e) =>
                        updateRow(row.tempId, (r) => ({
                          ...r,
                          video_url: e.target.value,
                        }))
                      }
                      placeholder={
                        row.source_type === "youtube"
                          ? "https://www.youtube.com/watch?v=..."
                          : "https://.../video.mp4"
                      }
                      className={inputClass}
                    />
                    {ytId && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                        alt="Thumbnail preview"
                        className="w-20 h-11 rounded-xl object-cover border border-stone-200 dark:border-[#343B54] shrink-0 hidden sm:block"
                      />
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}

        {/* Bottom Actions Bar */}
        <div className="sticky bottom-24 md:bottom-4 z-20 bg-white/95 dark:bg-[#23283A]/95 backdrop-blur-md rounded-2xl border-2 border-stone-200 dark:border-[#343B54] p-3.5 shadow-lg flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleAddRow(1)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] hover:bg-stone-200 dark:hover:bg-[#30364D] text-stone-700 dark:text-stone-200 text-xs font-extrabold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Section Video
          </button>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400 hidden sm:inline tabular-nums">
              {nonEmptyRows.length} video siap disimpan (Draft)
            </span>
            <button
              type="submit"
              disabled={saving || nonEmptyRows.length === 0}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan {nonEmptyRows.length} Draft</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
