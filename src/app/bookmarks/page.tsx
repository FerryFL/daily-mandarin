"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Bookmark,
  Film,
  LogIn,
  PenTool,
  Play,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { HskBadge } from "@/components/HskBadge";
import { HanziScratchpad } from "@/components/HanziScratchpad";
import { formatTime, getWordHskLevel } from "@/lib/mandarin/processor";
import { speakMandarin } from "@/lib/mandarin/tts";
import {
  formatHskLevelLabel,
  type HskLevel,
  type MandarinVideoBookmark,
  type MandarinWordBookmark,
} from "@/types/mandarin";

export default function BookmarksPage() {
  const { user, loading: authLoading } = useAuth();
  const { hskVersion, hskLevels, t } = usePreferences();
  const toast = useToast();
  const [tab, setTab] = useState<"words" | "videos">("words");
  const [hskFilter, setHskFilter] = useState<HskLevel | "all">("all");
  const [words, setWords] = useState<MandarinWordBookmark[]>([]);
  const [videos, setVideos] = useState<MandarinVideoBookmark[]>([]);
  const [practiceWord, setPracticeWord] = useState<MandarinWordBookmark | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: "word"; id: string; label: string }
    | { type: "video"; id: string; label: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      fetch("/api/bookmarks/words").then((r) => (r.ok ? r.json() : { data: [] })),
      fetch("/api/bookmarks/videos").then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([wordRes, videoRes]) => {
        if (Array.isArray(wordRes.data)) setWords(wordRes.data);
        if (Array.isArray(videoRes.data)) setVideos(videoRes.data);
      })
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  useEffect(() => {
    if (hskVersion === "2.0" && hskFilter === 7) {
      setHskFilter("all");
    }
  }, [hskVersion, hskFilter]);

  const resolvedWords = useMemo(
    () =>
      words.map((w) => ({
        ...w,
        hsk_level: getWordHskLevel(w.hanzi, hskVersion, w.hsk_level),
      })),
    [words, hskVersion]
  );

  const filteredWords = useMemo(() => {
    if (hskFilter === "all") return resolvedWords;
    return resolvedWords.filter((w) => w.hsk_level === hskFilter);
  }, [resolvedWords, hskFilter]);

  const deleteWordBookmark = async (id: string) => {
    const res = await fetch(`/api/bookmarks/words?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setWords((prev) => prev.filter((w) => w.id !== id));
      toast.success("Kosakata dihapus dari Bookmark.");
    }
  };

  const deleteVideoBookmark = async (id: string) => {
    const res = await fetch(`/api/bookmarks/videos?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setVideos((prev) => prev.filter((v) => v.id !== id));
      toast.success("Video dihapus dari Bookmark.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.type === "word") {
        await deleteWordBookmark(confirmDelete.id);
      } else {
        await deleteVideoBookmark(confirmDelete.id);
      }
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const speak = (text: string) => {
    speakMandarin(text, 0.9);
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-48 bg-amber-100 dark:bg-stone-800 rounded-2xl animate-pulse mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-100 dark:border-stone-800 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-[#FF5A5F] flex items-center justify-center mx-auto border-2 border-amber-200 dark:border-amber-800">
          <Bookmark className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          {t.bookmarksGuestTitle}
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          {t.bookmarksGuestDesc}
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] text-white border-b-4 border-rose-700 text-sm font-extrabold hover:bg-rose-500 transition-all"
        >
          <LogIn className="w-4 h-4" />
          {t.signInWithGoogle}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
            {t.bookmarksTitle}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            {t.bookmarksSubtitle}
          </p>
        </div>

        <div className="flex justify-center">
          <Link
            href="/flashcards"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold bg-[#FF5A5F] text-white border-b-4 border-rose-700 hover:bg-rose-500 active:border-b-0 active:translate-y-0.5 transition-all shadow-xs"
          >
            <Sparkles className="w-4 h-4 text-amber-200" />
            Mulai Flashcard ({words.length}) →
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("words")}
          className={`px-4 py-2 rounded-2xl text-sm font-extrabold transition-all cursor-pointer border-b-3 ${
            tab === "words"
              ? "bg-[#FF5A5F] text-white border-rose-700"
              : "bg-white dark:bg-[#262B3D] border-2 border-amber-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-amber-50 dark:hover:bg-stone-800"
          }`}
        >
          {t.tabHanziWords} ({words.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("videos")}
          className={`px-4 py-2 rounded-2xl text-sm font-extrabold transition-all cursor-pointer border-b-3 ${
            tab === "videos"
              ? "bg-[#FF5A5F] text-white border-rose-700"
              : "bg-white dark:bg-[#262B3D] border-2 border-amber-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-amber-50 dark:hover:bg-stone-800"
          }`}
        >
          {t.tabSavedVideos} ({videos.length})
        </button>
      </div>

      {tab === "words" ? (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setHskFilter("all")}
              className={`px-3 py-1.5 rounded-2xl text-xs font-extrabold cursor-pointer ${
                hskFilter === "all"
                  ? "bg-[#FF5A5F] text-white"
                  : "bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-[#30364D]"
              }`}
            >
              {t.allCount} ({words.length})
            </button>
            {hskLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setHskFilter(lvl)}
                className={`px-3 py-1.5 rounded-2xl text-xs font-extrabold cursor-pointer ${
                  hskFilter === lvl
                    ? "bg-[#FF5A5F] text-white"
                    : "bg-white dark:bg-[#262B3D] border-2 border-amber-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-amber-50 dark:hover:bg-stone-800"
                }`}
              >
                {formatHskLevelLabel(lvl)}
              </button>
            ))}
          </div>

          {filteredWords.length === 0 ? (
            <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200 dark:border-stone-800 p-12 text-center space-y-2">
              <Bookmark className="w-9 h-9 text-amber-300 dark:text-stone-600 mx-auto" />
              <p className="font-extrabold text-stone-800 dark:text-stone-100">
                {t.emptyWordsTitle}
              </p>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                {t.emptyWordsDesc}
              </p>
              <Link
                href="/"
                className="inline-block mt-2 px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white text-xs font-extrabold border-b-4 border-rose-700"
              >
                {t.startWatching}
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredWords.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200/80 dark:border-stone-800 border-b-4 p-5 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font">
                          {item.hanzi}
                        </span>
                        <span className="text-sm font-bold text-[#FF5A5F]">
                          {item.pinyin}
                        </span>
                        <HskBadge level={item.hsk_level} size="xs" />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPracticeWord(item)}
                          title="Latihan tulis Hanzi"
                          className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <PenTool className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => speak(item.hanzi)}
                          title={t.listenPronunciation}
                          className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              type: "word",
                              id: item.id,
                              label: item.hanzi,
                            })
                          }
                          title="Hapus bookmark"
                          className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm font-bold text-stone-800 dark:text-stone-200">
                      {item.meaning_id}
                    </p>

                    {item.context_sentence && (
                      <div className="p-3 rounded-2xl bg-[#FFFBF2] dark:bg-stone-900 border border-amber-200/70 dark:border-stone-800 text-xs space-y-0.5">
                        <p className="font-bold text-stone-900 dark:text-stone-100 hanzi-font text-sm">
                          {item.context_sentence}
                        </p>
                        {item.context_pinyin && (
                          <p className="text-stone-500 dark:text-stone-400">
                            {item.context_pinyin}
                          </p>
                        )}
                        {item.context_meaning_id && item.context_meaning_id !== "-" && (
                          <p className="text-stone-600 dark:text-stone-300">
                            {item.context_meaning_id}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {item.video_id && (
                    <div className="pt-2 border-t border-amber-100 dark:border-stone-800 flex items-center justify-between text-xs">
                      <span className="text-stone-400 font-medium truncate max-w-[65%]">
                        {item.video_title || t.sourceVideo}
                      </span>
                      <Link
                        href={`/watch/${item.video_id}${
                          item.timestamp_seconds != null
                            ? `?t=${Math.floor(Number(item.timestamp_seconds))}`
                            : ""
                        }`}
                        className="inline-flex items-center gap-1 font-extrabold text-[#FF5A5F] hover:text-rose-700"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        {t.play}{" "}
                        {item.timestamp_seconds != null
                          ? formatTime(Number(item.timestamp_seconds))
                          : ""}
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200 dark:border-stone-800 p-12 text-center space-y-2">
          <Film className="w-9 h-9 text-amber-300 dark:text-stone-600 mx-auto" />
          <p className="font-extrabold text-stone-800 dark:text-stone-100">
            {t.emptySavedVideosTitle}
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {t.emptySavedVideosDesc}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((vb) => {
            const v = vb.video;
            if (!v) return null;
            return (
              <div
                key={vb.id}
                className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200/80 dark:border-stone-800 border-b-4 p-5 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <HskBadge
                      level={v.hsk_level}
                      maxLevel={v.hsk_level_max}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          type: "video",
                          id: vb.id,
                          label: v.title,
                        })
                      }
                      title="Hapus bookmark video"
                      className="p-1.5 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <Link
                    href={`/watch/${v.slug || v.id}`}
                    className="font-extrabold text-stone-900 dark:text-stone-100 hover:text-[#FF5A5F] block leading-snug"
                  >
                    {v.title}
                  </Link>
                  {v.description && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2">
                      {v.description}
                    </p>
                  )}
                </div>
                <Link
                  href={`/watch/${v.slug || v.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF5A5F] hover:text-rose-700"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {t.continueLearning}
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {/* Free Handwriting Practice Modal from Bookmarks */}
      {practiceWord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setPracticeWord(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font">
                    {practiceWord.hanzi}
                  </span>
                  <HskBadge level={practiceWord.hsk_level} size="xs" />
                </div>
                <p className="text-xs font-bold text-[#FF5A5F]">
                  {practiceWord.pinyin} ·{" "}
                  <span className="text-stone-600 dark:text-stone-300">
                    {practiceWord.meaning_id}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPracticeWord(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <HanziScratchpad hanzi={practiceWord.hanzi} size={230} />
          </div>
        </div>
      )}

      {/* Confirm Delete Bookmark Popup */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => !deleting && setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] shadow-2xl p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F] flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                Hapus Bookmark?
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
                Yakin ingin menghapus{" "}
                <strong className="text-stone-800 dark:text-stone-200">
                  &ldquo;{confirmDelete.label}&rdquo;
                </strong>{" "}
                dari daftar bookmark kamu?
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="flex-1 px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 text-xs font-bold hover:bg-stone-200 dark:hover:bg-[#30364D] transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
