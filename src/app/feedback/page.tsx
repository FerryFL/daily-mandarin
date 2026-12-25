"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Film,
  Loader2,
  MessageSquareHeart,
  Send,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";

type FeedbackCategory = "caption" | "translation" | "timing" | "other";

function FeedbackFormContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { lang } = usePreferences();
  const isEn = lang === "en";

  const videoId = searchParams.get("videoId") || "";
  const videoTitle = searchParams.get("videoTitle") || "";
  const videoSlug = searchParams.get("videoSlug") || "";

  const [category, setCategory] = useState<FeedbackCategory>("caption");
  const [timestampNote, setTimestampNote] = useState("");
  const [message, setMessage] = useState("");
  const [senderName, setSenderName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const backHref = videoSlug ? `/watch/${videoSlug}` : "/";

  const categories: Array<{ id: FeedbackCategory; label: string }> = [
    { id: "caption", label: isEn ? "Caption / Hanzi" : "Caption / Hanzi" },
    { id: "translation", label: isEn ? "Translation" : "Terjemahan" },
    { id: "timing", label: isEn ? "Timing" : "Timing" },
    { id: "other", label: isEn ? "Other" : "Lainnya" },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (message.trim().length < 3) {
      setErrorMsg(
        isEn
          ? "Please write a short description of the issue."
          : "Tuliskan catatan atau koreksi singkat minimal 3 karakter."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoId || null,
          videoTitle: videoTitle || null,
          category,
          timestampNote: timestampNote.trim() || null,
          message: message.trim(),
          senderName: user ? null : senderName.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(
          json.error ||
            (isEn ? "Failed to send feedback." : "Gagal mengirim feedback.")
        );
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorMsg(
        isEn
          ? "Network error. Please try again."
          : "Terjadi kesalahan jaringan. Coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-emerald-200 dark:border-emerald-800/70 p-7 sm:p-9 text-center space-y-5 shadow-xs">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100">
              {isEn ? "Thank you for your feedback!" : "Terima kasih atas feedback-nya!"}
            </h1>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              {isEn
                ? "Your note has been sent to our team so we can improve the captions."
                : "Laporanmu sudah masuk ke tim kami untuk segera diperbaiki."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link
              href={backHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              {videoSlug
                ? isEn
                  ? "Back to Video"
                  : "Kembali ke Video"
                : isEn
                ? "Back to Home"
                : "Kembali ke Beranda"}
            </Link>
            <button
              type="button"
              onClick={() => {
                setMessage("");
                setTimestampNote("");
                setSubmitted(false);
              }}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 text-sm font-extrabold hover:bg-stone-200 dark:hover:bg-[#30364D] transition-colors cursor-pointer"
            >
              {isEn ? "Send Another" : "Kirim Lagi"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {videoSlug
          ? isEn
            ? "Back to Video"
            : "Kembali ke Video"
          : isEn
          ? "Back to Home"
          : "Kembali ke Beranda"}
      </Link>

      <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FF5A5F]">
            <MessageSquareHeart className="w-4 h-4" />
            <span>{isEn ? "Caption Feedback" : "Feedback Caption"}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
            {isEn ? "Report an Issue" : "Kirim Koreksi & Masukan"}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            {isEn
              ? "Spotted a wrong Hanzi, pinyin, translation, or timing? Let us know below."
              : "Nemu Hanzi, terjemahan, atau timing yang kurang pas? Kasih tahu kami di sini."}
          </p>
        </div>

        {videoTitle && (
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] flex items-center gap-2.5">
            <Film className="w-4 h-4 text-[#FF5A5F] shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                Video
              </p>
              <p className="text-xs sm:text-sm font-extrabold text-stone-800 dark:text-stone-100 truncate">
                {videoTitle}
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Category */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
              {isEn ? "Type" : "Kategori"}
            </label>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 transition-all cursor-pointer ${
                    category === c.id
                      ? "bg-[#FF5A5F] border-rose-700 text-white shadow-xs"
                      : "bg-stone-50 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F]/60"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Timestamp (optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
              {isEn ? "Timestamp" : "Menit / Detik"}{" "}
              <span className="font-normal text-stone-400">
                ({isEn ? "optional" : "opsional"})
              </span>
            </label>
            <input
              type="text"
              value={timestampNote}
              onChange={(e) => setTimestampNote(e.target.value)}
              placeholder={isEn ? "e.g. 01:24" : "Contoh: 01:24"}
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-stone-50/70 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors"
            />
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
              {isEn ? "Details" : "Detail Koreksi / Masukan"}
            </label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                isEn
                  ? "Describe the incorrect caption or suggested correction..."
                  : "Tuliskan bagian yang salah atau saran perbaikannya..."
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-stone-50/70 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors resize-y"
            />
          </div>

          {/* Optional sender name for guests */}
          {!user && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
                {isEn ? "Your Name" : "Nama"}{" "}
                <span className="font-normal text-stone-400">
                  ({isEn ? "optional" : "opsional"})
                </span>
              </label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder={isEn ? "Anonymous" : "Anonim"}
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl border-2 border-stone-200 dark:border-[#343B54] bg-stone-50/70 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#191D2A] focus:outline-none focus:border-[#FF5A5F] transition-colors"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isEn ? "Sending..." : "Mengirim..."}</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>{isEn ? "Send Feedback" : "Kirim Feedback"}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function FeedbackPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
          <div className="h-96 rounded-3xl bg-stone-200 dark:bg-[#262B3D] animate-pulse" />
        </div>
      }
    >
      <FeedbackFormContent />
    </Suspense>
  );
}
