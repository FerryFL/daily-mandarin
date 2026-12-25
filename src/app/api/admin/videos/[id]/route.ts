import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery, getPool } from "@/lib/db";
import { VIDEOS_CACHE_TAG } from "@/lib/videos";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const [videos, sections, captions] = await Promise.all([
    dbQuery(`select * from public.mandarin_videos where id = $1`, [id]),
    dbQuery(
      `select * from public.mandarin_sections where video_id = $1 order by section_order asc`,
      [id]
    ),
    dbQuery(
      `select * from public.mandarin_captions where video_id = $1 order by line_order asc`,
      [id]
    ),
  ]);

  if (videos.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    video: videos[0],
    sections,
    captions,
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: videoId } = await params;
  const body = await req.json();
  const { video, sections = [], captions = [] } = body;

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

    await client.query(
      `update public.mandarin_videos
       set title = $1, slug = $2, description = $3, source_type = $4,
           video_url = $5, youtube_id = $6, thumbnail_url = $7,
           hsk_level = $8, hsk_level_max = $9, category = $10, series = $11,
           duration_seconds = $12, clip_start_seconds = $13,
           clip_end_seconds = $14, is_published = $15
       where id = $16`,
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
        videoId,
      ]
    );

    await client.query(
      `delete from public.mandarin_captions where video_id = $1`,
      [videoId]
    );
    await client.query(
      `delete from public.mandarin_sections where video_id = $1`,
      [videoId]
    );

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

    await client.query("COMMIT");
    revalidateTag(VIDEOS_CACHE_TAG);
    revalidatePath("/");
    revalidatePath(`/watch/${videoId}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    const msg = err instanceof Error ? err.message : "Gagal memperbarui video";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json();

  const hasPublished = typeof body.is_published === "boolean";
  const hasDemo = typeof body.is_demo === "boolean";

  if (!hasPublished && !hasDemo) {
    return NextResponse.json(
      { error: "Tidak ada field yang diperbarui." },
      { status: 400 }
    );
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    if (hasDemo) {
      if (body.is_demo) {
        // Ensure only 1 video is marked as demo at a time
        await client.query(
          `update public.mandarin_videos set is_demo = false where is_demo = true and id <> $1`,
          [id]
        );
        await client.query(
          `update public.mandarin_videos set is_demo = true where id = $1`,
          [id]
        );
      } else {
        await client.query(
          `update public.mandarin_videos set is_demo = false where id = $1`,
          [id]
        );
      }
    }

    if (hasPublished) {
      await client.query(
        `update public.mandarin_videos set is_published = $1 where id = $2`,
        [body.is_published, id]
      );
    }

    await client.query("COMMIT");
    revalidateTag(VIDEOS_CACHE_TAG);
    revalidatePath("/");
    revalidatePath(`/watch/${id}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    const msg = err instanceof Error ? err.message : "Gagal memperbarui video";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  await dbQuery(`delete from public.mandarin_videos where id = $1`, [id]);
  revalidateTag(VIDEOS_CACHE_TAG);
  revalidatePath("/");
  return NextResponse.json({ ok: true });
}
