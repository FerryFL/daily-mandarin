import { notFound } from "next/navigation";
import Link from "next/link";
import { isDatabaseConfigured } from "@/lib/db";
import { getVideoDetailCached } from "@/lib/videos";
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

  const bundle = await getVideoDetailCached(id);
  if (!bundle) {
    notFound();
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
