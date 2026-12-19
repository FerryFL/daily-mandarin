import { notFound } from "next/navigation";
import Link from "next/link";
import { dbQuery, isDatabaseConfigured } from "@/lib/db";
import { VideoLearner } from "@/components/VideoLearner";
import type {
  MandarinCaption,
  MandarinSection,
  MandarinVideo,
} from "@/types/mandarin";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const videoRows = UUID_REGEX.test(id)
    ? await dbQuery<MandarinVideo>(
        `select * from public.mandarin_videos where id = $1 limit 1`,
        [id]
      )
    : await dbQuery<MandarinVideo>(
        `select * from public.mandarin_videos where slug = $1 limit 1`,
        [id]
      );

  if (!videoRows[0]) {
    notFound();
  }

  const video: MandarinVideo = {
    ...videoRows[0],
    clip_start_seconds:
      videoRows[0].clip_start_seconds != null
        ? Number(videoRows[0].clip_start_seconds)
        : 0,
    clip_end_seconds:
      videoRows[0].clip_end_seconds != null
        ? Number(videoRows[0].clip_end_seconds)
        : null,
  };

  const [sectionsData, captionsData] = await Promise.all([
    dbQuery<MandarinSection>(
      `select * from public.mandarin_sections where video_id = $1 order by section_order asc`,
      [video.id]
    ),
    dbQuery<MandarinCaption>(
      `select * from public.mandarin_captions where video_id = $1 order by line_order asc`,
      [video.id]
    ),
  ]);

  const sections = sectionsData.map((s) => ({
    ...s,
    start_time: Number(s.start_time),
    end_time: Number(s.end_time),
  }));

  const captions = captionsData.map((c) => ({
    ...c,
    start_time: Number(c.start_time),
    end_time: Number(c.end_time),
    tokens: Array.isArray(c.tokens) ? c.tokens : [],
  }));

  return (
    <VideoLearner
      video={video}
      sections={sections}
      captions={captions}
      initialTime={initialTime}
    />
  );
}
