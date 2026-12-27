"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, Sparkles } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { BrandLogo } from "@/components/BrandLogo";
import { usePreferences } from "@/components/PreferencesProvider";

export default function LoginPage() {
  const { t } = usePreferences();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (res?.error) {
        setErrorMsg(
          res.error.message ||
            "Google sign-in failed. Make sure GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are configured in .env."
        );
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to sign in with Google."
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-amber-200 dark:border-stone-800 shadow-lg p-7 sm:p-9 space-y-6 text-center">
        <div className="space-y-3">
          <div className="w-16 h-16 rounded-3xl bg-[#FF5A5F] text-white flex items-center justify-center mx-auto shadow-md border-b-4 border-rose-800 p-1.5">
            <BrandLogo className="w-full h-full" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            {t.loginBadge}
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
            {t.loginTitle}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
            {t.loginSubtitle}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-3 py-3.5 px-5 rounded-2xl bg-white dark:bg-stone-900 border-2 border-stone-200 dark:border-stone-700 border-b-4 hover:bg-amber-50/70 dark:hover:bg-stone-800 hover:border-amber-300 active:border-b-2 active:translate-y-0.5 text-stone-800 dark:text-stone-100 text-sm font-extrabold transition-all cursor-pointer disabled:opacity-60 shadow-xs"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          {loading ? t.connectingGoogle : t.continueWithGoogle}
        </button>

        <div className="pt-2 border-t border-stone-100 dark:border-stone-800 space-y-2 text-xs text-stone-500 dark:text-stone-400">
          <div>
            {t.guestPrompt}{" "}
            <Link
              href="/"
              className="font-extrabold text-[#FF5A5F] hover:underline"
            >
              {t.continueAsGuest}
            </Link>
          </div>
          <p className="text-[11px] text-stone-400 dark:text-stone-500 leading-relaxed">
            Dengan masuk, kamu menyetujui{" "}
            <Link href="/privacy" className="underline hover:text-[#FF5A5F]">
              Kebijakan Privasi
            </Link>{" "}
            &amp;{" "}
            <Link href="/dmca" className="underline hover:text-[#FF5A5F]">
              Ketentuan / DMCA
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
