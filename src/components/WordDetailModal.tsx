"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, Volume2, X, LogIn, PenTool } from "lucide-react";
import { HskBadge } from "@/components/HskBadge";
import { HanziScratchpad } from "@/components/HanziScratchpad";
import { usePreferences } from "@/components/PreferencesProvider";
import { resolveTokenForVersion } from "@/lib/mandarin/processor";
import { preloadMandarin, speakMandarin } from "@/lib/mandarin/tts";
import type { CaptionToken, MandarinCaption } from "@/types/mandarin";

interface WordDetailModalProps {
  token: CaptionToken | null;
  caption: MandarinCaption | null;
  contextLabel?: string;
  isBookmarked: boolean;
  bookmarkLoading: boolean;
  isLoggedIn: boolean;
  onClose: () => void;
  onToggleBookmark: (token: CaptionToken, caption: MandarinCaption | null) => void;
}

export function WordDetailModal({
  token,
  caption,
  contextLabel,
  isBookmarked,
  bookmarkLoading,
  isLoggedIn,
  onClose,
  onToggleBookmark,
}: WordDetailModalProps) {
  const { hskVersion, t } = usePreferences();
  const [showWritePad, setShowWritePad] = useState(true);

  useEffect(() => {
    setShowWritePad(true);
    if (token?.text) {
      preloadMandarin([token.text], 0.9);
    }
  }, [token?.text]);

  if (!token) return null;

  const resolvedToken = resolveTokenForVersion(token, hskVersion);
  const primaryMeaning = resolvedToken.meaning_id || t.noMeaningYet;

  const speakWord = (text: string) => {
    speakMandarin(text, 0.9);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#262B3D] rounded-3xl shadow-2xl border-2 border-stone-200 dark:border-[#343B54] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 pb-4 border-b border-amber-100 dark:border-stone-800 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-4xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font tracking-wide">
                {token.text}
              </span>
              <HskBadge level={resolvedToken.hsk_level} size="md" />
              <button
                type="button"
                onClick={() => speakWord(token.text)}
                title={t.listenPronunciation}
                className="p-2 rounded-full bg-amber-100 dark:bg-stone-800 text-amber-800 dark:text-amber-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 hover:text-[#FF5A5F] transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1 text-lg font-bold text-[#FF5A5F]">
              {token.pinyin || "-"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              {t.meaningLabel}
            </span>
            <p className="mt-1 text-base font-extrabold text-stone-900 dark:text-stone-100">
              {primaryMeaning}
            </p>
          </div>

          {/* Character-by-character breakdown */}
          {resolvedToken.chars && resolvedToken.chars.length > 0 && (
            <div className="pt-3 border-t border-amber-100 dark:border-stone-800">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 block mb-2">
                {t.charBreakdown} ({resolvedToken.chars.length} {t.charsUnit})
              </span>
              <div className="grid grid-cols-1 gap-2">
                {resolvedToken.chars.map((ch, idx) => (
                  <div
                    key={`${ch.char}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-[#FFFBF2] dark:bg-stone-900 border border-amber-100 dark:border-stone-800"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 hanzi-font w-8 text-center">
                        {ch.char}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[#FF5A5F]">
                          {ch.pinyin}
                        </div>
                        <div className="text-xs text-stone-600 dark:text-stone-300">
                          {ch.meaning_id || "-"}
                        </div>
                      </div>
                    </div>
                    <HskBadge level={ch.hsk_level} size="xs" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sentence Context */}
          {caption && (
            <div className="pt-3 border-t border-stone-200 dark:border-[#343B54]">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400 block mb-1.5">
                {contextLabel || t.contextInVideo}
              </span>
              <div className="p-3 rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] space-y-1">
                <p className="text-base font-bold text-stone-900 dark:text-stone-100 hanzi-font">
                  {caption.hanzi}
                </p>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {caption.pinyin}
                </p>
                {caption.meaning_id && caption.meaning_id !== "-" && (
                  <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    {caption.meaning_id}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Free Handwriting Practice (Open by default, at the very bottom) */}
          <div className="pt-3 border-t border-stone-200 dark:border-[#343B54]">
            <button
              type="button"
              onClick={() => setShowWritePad((v) => !v)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-extrabold border-2 transition-colors cursor-pointer ${
                showWritePad
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-[#FF5A5F]"
                  : "bg-[#F8F7F5] dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <PenTool className="w-3.5 h-3.5" />
                Latihan Tulis Hanzi (Free Handwriting)
              </span>
              <span className="text-[11px] opacity-80">
                {showWritePad ? "Tutup" : "Buka"}
              </span>
            </button>

            {showWritePad && (
              <div className="mt-3 p-3 rounded-2xl bg-white dark:bg-[#1E2230] border border-stone-200 dark:border-[#343B54]">
                <HanziScratchpad hanzi={token.text} size={200} />
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[#FFFBF2] dark:bg-stone-900/70 border-t border-amber-100 dark:border-stone-800 flex items-center justify-between gap-3">
          {isLoggedIn ? (
            <button
              type="button"
              disabled={bookmarkLoading}
              onClick={() => onToggleBookmark(token, caption)}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-extrabold border-b-4 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-60 ${
                isBookmarked
                  ? "bg-amber-400 border-amber-600 text-stone-950 hover:bg-amber-300"
                  : "bg-[#FF5A5F] border-rose-700 text-white hover:bg-rose-500"
              }`}
            >
              {isBookmarked ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  {t.savedInBookmarks}
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4" />
                  {t.saveToBookmarks}
                </>
              )}
            </button>
          ) : (
            <Link
              href="/login"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-extrabold bg-stone-900 dark:bg-amber-400 text-white dark:text-stone-950 border-b-4 border-stone-950 dark:border-amber-600 hover:opacity-90 transition-all"
            >
              <LogIn className="w-4 h-4" />
              {t.signInToBookmark}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
