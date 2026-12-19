"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { X, Youtube, Send, CheckCircle2, Film, LogIn, Lock } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { extractYoutubeId } from "@/lib/mandarin/processor";

interface RequestVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  "Drama",
  "Vlog",
  "Variety",
  "Podcast",
  "Klip Pendek",
];

export function RequestVideoModal({ isOpen, onClose }: RequestVideoModalProps) {
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Drama");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const previewYoutubeId = useMemo(
    () => extractYoutubeId(youtubeUrl.trim()),
    [youtubeUrl]
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!youtubeUrl.trim()) {
      toast.error("Masukkan link YouTube terlebih dahulu.");
      return;
    }
    if (!previewYoutubeId) {
      toast.error("Link YouTube tidak valid. Pastikan pakai link youtube.com atau youtu.be.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtube_url: youtubeUrl.trim(),
          title: title.trim(),
          category,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengirim request video.");
        return;
      }

      toast.success("Request video berhasil dikirim! Admin akan segera memprosesnya.");
      setYoutubeUrl("");
      setTitle("");
      setCategory("Drama");
      setNotes("");
      onClose();
    } catch {
      toast.error("Terjadi kesalahan jaringan. Coba lagi ya.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-[#343B54] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-[#FF5A5F] flex items-center justify-center shrink-0">
              <Youtube className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Request Video / Drama China
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Kirim link YouTube favoritmu untuk dibuatkan caption interaktif
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1D2130] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Require Login or Show Form */}
        {authLoading ? (
          <div className="p-8 text-center text-sm text-stone-400">
            Memeriksa akun...
          </div>
        ) : !user ? (
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Login Diperlukan
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-sm mx-auto leading-relaxed">
                Masuk dengan akun Google terlebih dahulu supaya kamu bisa mengirim request link YouTube atau drama China ke admin.
              </p>
            </div>
            <div className="pt-1 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-[#1D2130] transition-colors cursor-pointer"
              >
                Nanti Saja
              </button>
              <Link
                href="/login"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk dengan Google
              </Link>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              Link YouTube <span className="text-[#FF5A5F]">*</span>
            </label>
            <input
              type="url"
              required
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors"
            />
          </div>

          {/* Live YouTube Thumbnail Preview */}
          {previewYoutubeId && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-stone-50 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://img.youtube.com/vi/${previewYoutubeId}/mqdefault.jpg`}
                alt="Preview YouTube"
                className="w-24 aspect-video rounded-lg object-cover shrink-0 bg-stone-900"
              />
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5A5F]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Link YouTube terdeteksi
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 font-mono truncate mt-0.5">
                  ID: {previewYoutubeId}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                Judul Drama / Video
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misal: Hidden Love Ep 1 (Adegan Kafe)"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F] cursor-pointer"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              Catatan untuk Admin (Opsional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Tolong potong menit 03:00 - 08:00, atau ada subtitle Mandarin di videonya."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors resize-none"
            />
          </div>

          <div className="pt-1 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-stone-400">
              <Film className="w-3.5 h-3.5" />
              Maks. 15 menit per klip
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-[#1D2130] transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? "Mengirim..." : "Kirim Request"}
              </button>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
