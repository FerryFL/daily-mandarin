import { notFound } from "next/navigation";
import Link from "next/link";
import { Lock, LogIn, ArrowLeft } from "lucide-react";
import { getServerSessionUser } from "@/lib/auth-server";
import { isDatabaseConfigured } from "@/lib/db";
import { getDemoVideoId, getVideoDetailCached } from "@/lib/videos";
import { VideoLearner } from "@/components/VideoLearner";

export const dynamic = "force-dynamic";

export default async function WatchVideoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const initialTime = t ? Math.max(0, Number(t) || 0) : 0;

  if (!isDatabaseConfigured()) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-extrabold text-stone-900">
          Database Belum Terhubung
        </h1>
        <p className="text-sm text-stone-600">
          Pastikan <code className="bg-amber-100 px-1.5 py-0.5 rounded">.env</code> sudah berisi <code className="bg-amber-100 px-1.5 py-0.5 rounded">DATABASE_URL</code>.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white text-sm font-extrabold"
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  const [bundle, sessionUser] = await Promise.all([
    getVideoDetailCached(id),
    getServerSessionUser(),
  ]);
  if (!bundle) {
    notFound();
  }

  if (!sessionUser) {
    const isAllowedDemo =
      Boolean(bundle.video.is_demo) ||
      bundle.video.id === (await getDemoVideoId());
    if (!isAllowedDemo) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border-2 border-amber-200 dark:border-amber-800">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-stone-100">
              Masuk untuk Menonton Video Ini
            </h1>
            <p className="text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
              Video <strong className="text-stone-800 dark:text-stone-200">{bundle.video.title}</strong> khusus untuk pengguna yang sudah masuk. Login gratis dengan Google untuk membuka semua video!
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-sm font-extrabold border-b-4 border-rose-800 active:border-b-0 active:translate-y-0.5 transition-all"
            >
              <LogIn className="w-4 h-4" />
              Masuk dengan Google
            </Link>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 text-sm font-extrabold hover:border-[#FF5A5F]/60 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      );
    }
  }

  return (
    <VideoLearner
      video={bundle.video}
      sections={bundle.sections}
      captions={bundle.captions}
      initialTime={initialTime}
    />
  );
}
