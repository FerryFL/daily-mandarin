import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery, getPool } from "@/lib/db";
import { VIDEOS_CACHE_TAG } from "@/lib/videos";

const naturalTitleCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await dbQuery<{ title: string }>(
    `select * from public.mandarin_videos order by lower(title) asc, created_at asc`
  );
  rows.sort((a, b) => naturalTitleCollator.compare(a.title ?? "", b.title ?? ""));
  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { video, sections = [], captions = [], requestId = null } = body;

  if (!video?.title || !video?.slug || !video?.video_url) {
    return NextResponse.json(
      { error: "Judul, slug, dan URL video wajib diisi" },
      { status: 400 }
    );
  }

  const MAX_CLIP_SECONDS = 1200; // 20 minutes
  const clipStart = Math.max(0, Number(video.clip_start_seconds) || 0);
  const clipEnd =
    video.clip_end_seconds != null && video.clip_end_seconds !== ""
      ? Number(video.clip_end_seconds)
      : null;

  if (clipEnd !== null) {
    if (clipEnd <= clipStart) {
      return NextResponse.json(
        { error: "Waktu akhir crop harus lebih besar dari waktu mulai." },
        { status: 400 }
      );
    }
    if (clipEnd - clipStart > MAX_CLIP_SECONDS) {
      return NextResponse.json(
        { error: "Durasi video setelah crop maksimal 20 menit (1200 detik)." },
        { status: 400 }
      );
    }
  } else if (
    video.duration_seconds != null &&
    Number(video.duration_seconds) > MAX_CLIP_SECONDS
  ) {
    return NextResponse.json(
      { error: "Video lebih dari 20 menit wajib di-crop terlebih dahulu (maksimal 20 menit)." },
      { status: 400 }
    );
  }

  const effectiveDuration =
    clipEnd !== null
      ? Math.round(clipEnd - clipStart)
      : video.duration_seconds != null
      ? Math.min(MAX_CLIP_SECONDS, Math.round(Number(video.duration_seconds)))
      : null;

  const hskLevel = Math.min(7, Math.max(1, Number(video.hsk_level) || 1));
  const rawHskMax =
    video.hsk_level_max != null && video.hsk_level_max !== ""
      ? Number(video.hsk_level_max)
      : null;
  const hskLevelMax =
    rawHskMax != null && Number.isFinite(rawHskMax) && rawHskMax > hskLevel
      ? Math.min(7, Math.round(rawHskMax))
      : null;

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    const seriesName =
      typeof video.series === "string" && video.series.trim()
        ? video.series.trim()
        : null;

    const vidRes = await client.query(
      `insert into public.mandarin_videos (
        title, slug, description, source_type, video_url, youtube_id,
        thumbnail_url, hsk_level, hsk_level_max, category, series, duration_seconds,
        clip_start_seconds, clip_end_seconds, is_published, created_by
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      returning id`,
      [
        video.title,
        video.slug,
        video.description || null,
        video.source_type || "youtube",
        video.video_url,
        video.youtube_id || null,
        video.thumbnail_url || null,
        hskLevel,
        hskLevelMax,
        video.category || "Drama",
        seriesName,
        effectiveDuration,
        clipStart,
        clipEnd,
        video.is_published ?? true,
        admin.id,
      ]
    );
    const videoId: string = vidRes.rows[0].id;

    const sectionIdMap = new Map<string, string>();
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];
      const secRes = await client.query(
        `insert into public.mandarin_sections (video_id, section_order, title, start_time, end_time)
         values ($1,$2,$3,$4,$5)
         returning id`,
        [
          videoId,
          i + 1,
          s.title || `Section ${i + 1}`,
          Number(s.start_time) || 0,
          Number(s.end_time) || 0,
        ]
      );
      if (s.tempId) sectionIdMap.set(s.tempId, secRes.rows[0].id);
    }

    for (let i = 0; i < captions.length; i++) {
      const c = captions[i];
      if (!c.hanzi?.trim()) continue;
      await client.query(
        `insert into public.mandarin_captions (
          video_id, section_id, line_order, start_time, end_time,
          hanzi, pinyin, meaning_id, meaning_en, tokens
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
        [
          videoId,
          sectionIdMap.get(c.sectionTempId) ?? null,
          i + 1,
          Number(c.start_time) || 0,
          Number(c.end_time) || 0,
          c.hanzi.trim(),
          c.pinyin || "",
          c.meaning_id || "-",
          c.meaning_en || null,
          JSON.stringify(c.tokens ?? []),
        ]
      );
    }

    if (requestId) {
      await client.query(
        `update public.mandarin_video_requests
         set status = 'approved', created_video_id = $1
         where id = $2`,
        [videoId, requestId]
      );
    }

    await client.query("COMMIT");
    revalidateTag(VIDEOS_CACHE_TAG);
    revalidatePath("/");
    return NextResponse.json({ id: videoId });
  } catch (err) {
    await client.query("ROLLBACK");
    const msg = err instanceof Error ? err.message : "Gagal menyimpan video";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    client.release();
  }
}
